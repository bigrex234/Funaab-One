"""Additive models and authenticated student tools."""

import hashlib
import secrets
from datetime import timedelta
from urllib.parse import urlparse
from flask import abort, request, render_template, redirect, url_for
from flask_login import current_user as me, login_required
from sqlalchemy import select, update, delete, func, case
from sqlalchemy.exc import IntegrityError
from campus import db, now, PLACES


class ApiKey(db.Model):
    __tablename__ = "student_api_key"
    id = db.Column(db.Integer, primary_key=True)
    owner = db.Column(
        db.Integer, db.ForeignKey("user.id", ondelete="CASCADE"), index=True
    )
    name = db.Column(db.String(50))
    digest = db.Column(db.String(64), unique=True)
    prefix = db.Column(db.String(13))
    window = db.Column(db.DateTime)
    hits = db.Column(db.Integer, default=0)


class ChatState(db.Model):
    __tablename__ = "chat_display"
    user = db.Column(
        db.Integer, db.ForeignKey("user.id", ondelete="CASCADE"), primary_key=True
    )
    chat = db.Column(
        db.Integer,
        db.ForeignKey("conversation.id", ondelete="CASCADE"),
        primary_key=True,
    )
    pinned = db.Column(db.Boolean, default=False)
    paper = db.Column(db.String(16), default="plain")


class Stamp(db.Model):
    __tablename__ = "chat_stamp"
    mid = db.Column(
        db.Integer, db.ForeignKey("message.id", ondelete="CASCADE"), primary_key=True
    )
    chat = db.Column(db.Integer, index=True)
    edited = db.Column(db.Boolean, default=False)
    expires = db.Column(db.DateTime, index=True)


class Watch(db.Model):
    __tablename__ = "reel_history"
    user = db.Column(
        db.Integer, db.ForeignKey("user.id", ondelete="CASCADE"), primary_key=True
    )
    clip = db.Column(
        db.Integer, db.ForeignKey("post.id", ondelete="CASCADE"), primary_key=True
    )
    seen = db.Column(db.DateTime, index=True)
    seconds = db.Column(db.Integer, default=0)
    folder = db.Column(db.String(40))


class Subtitles(db.Model):
    __tablename__ = "reel_subtitles"
    clip = db.Column(
        db.Integer, db.ForeignKey("post.id", ondelete="CASCADE"), primary_key=True
    )
    cues = db.Column(db.JSON)


def stamp(message):
    duration = request.form.get("lifetime", "0")
    if duration in ("3600", "86400", "604800"):
        db.session.flush()
        db.session.add(
            Stamp(
                mid=message.id,
                chat=message.conversation_id,
                expires=now() + timedelta(seconds=int(duration)),
            )
        )


def stamps(cid):
    return {
        r.mid: {
            "edited": r.edited,
            "until": r.expires.isoformat() + "Z" if r.expires else None,
        }
        for r in Stamp.query.filter_by(chat=cid)
    }


def purge(a):
    cutoff = now()
    expired = select(Stamp.mid).where(Stamp.expires <= cutoff)
    if db.session.scalar(expired.limit(1)) is None:
        return
    m = a.Message
    db.session.execute(
        update(m)
        .where(m.reply_to_message_id.in_(expired))
        .values(reply_to_message_id=None)
    )
    db.session.execute(
        delete(a.MessageReaction).where(a.MessageReaction.message_id.in_(expired))
    )
    db.session.execute(delete(m).where(m.id.in_(expired)))
    db.session.execute(delete(Stamp).where(Stamp.expires <= cutoff))
    db.session.commit()


def reel_page(a, posts, ctx):
    """Keep visibility filters on every view, including shared links."""
    q = posts.filter(a.Post.media_type == "video", a.Post.media_url.isnot(None))
    mode = request.args.get("view", "mix")
    history = Watch.query.filter_by(user=me.id)
    folders = sorted({f for f, in history.with_entities(Watch.folder).distinct() if f})
    folder = request.args.get("folder", "")
    if mode in ("history", "saved"):
        q = q.join(Watch, (Watch.clip == a.Post.id) & (Watch.user == me.id))
        if mode == "history":
            q = q.filter(Watch.seen.isnot(None)).order_by(Watch.seen.desc())
        else:
            q = q.filter(Watch.folder == folder if folder else Watch.folder.isnot(None))
    elif mode == "mine":
        q = q.filter(a.Post.user_id == me.id)
    elif mode == "mix":
        favorites = (
            select(a.Post.user_id)
            .join(Watch, Watch.clip == a.Post.id)
            .where(Watch.user == me.id, Watch.seen > now() - timedelta(days=30))
            .group_by(a.Post.user_id)
            .order_by(func.sum(Watch.seconds).desc())
            .limit(5)
            .correlate(None)
        )
        viewed = select(Watch.clip).where(Watch.user == me.id, Watch.seen.isnot(None))
        from sqlalchemy import or_

        tags = [
            word.strip() for word in (me.interests or "").split(",") if word.strip()
        ][:6]
        preferred = or_(
            a.Post.user_id.in_(favorites),
            *(a.Post.body.icontains(tag, autoescape=True) for tag in tags),
        )
        q = q.order_by(a.Post.id.in_(viewed), preferred.desc())
    from sqlalchemy.orm import joinedload

    videos = (
        q.options(joinedload(a.Post.author)).order_by(a.Post.id.desc()).limit(30).all()
    )
    requested = request.args.get("clip", type=int)
    if (
        requested
        and 0 < requested <= 2147483647
        and all(v.id != requested for v in videos)
    ):
        clip = posts.filter(
            a.Post.id == requested,
            a.Post.media_type == "video",
            a.Post.media_url.isnot(None),
        ).first()
        if clip:
            videos.insert(0, clip)
    ids = [p.id for p in videos]
    stats = (
        db.session.query(Watch.clip, func.count(Watch.seen), func.sum(Watch.seconds))
        .filter(Watch.clip.in_([p.id for p in videos if p.user_id == me.id]))
        .group_by(Watch.clip)
    )
    ctx.update(
        videos=videos,
        mode=mode,
        folders=folders,
        folder=folder,
        saves={w.clip: w.folder for w in history.filter(Watch.clip.in_(ids))},
        stats={i: (n, t) for i, n, t in stats},
        subtitles={
            s.clip: s.cues for s in Subtitles.query.filter(Subtitles.clip.in_(ids))
        },
    )


def cloud_video(url):
    parsed = urlparse(url or "")
    return (
        parsed.scheme == "https"
        and parsed.netloc == "res.cloudinary.com"
        and "/video/upload/" in parsed.path
    )


def trim(url, asset):
    raw = [request.form.get(k, "") for k in ("cut_start", "cut_end", "cover")]
    if not any(raw):
        return url
    length = float(asset.get("duration") or 0)
    start, end, cover = [float(v or d) for v, d in zip(raw, [0, length, 0])]
    if not cloud_video(url) or not (
        0 <= start < end <= length and (not raw[2] or start <= cover < end)
    ):
        raise ValueError("Choose a valid time range and a cover inside it.")
    # The cover is a frame relative to the trimmed clip, not the original file.
    edited = url.replace(
        "/video/upload/", f"/video/upload/so_{start:.3f},eo_{end:.3f}/", 1
    )
    return edited + (f"#cover={cover-start:.3f}" if raw[2] else "")


def install(a):
    app = a.app

    @app.before_request
    def expire_messages():
        if request.path.startswith("/messages") and me.is_authenticated:
            purge(a)

    @app.route("/developers", methods=["GET", "POST"])
    @login_required
    def developers():
        key = None
        keys = ApiKey.query.filter_by(owner=me.id)
        if request.method == "POST":
            if "revoke" in request.form:
                keys.filter_by(id=request.form.get("revoke", type=int)).delete()
                db.session.commit()
                return redirect(url_for("developers"))
            name = request.form.get("name", "").strip()
            if not 1 <= len(name) <= 50 or keys.count() >= 3:
                abort(400)
            key = "fo_" + secrets.token_urlsafe(32)
            db.session.add(
                ApiKey(
                    owner=me.id,
                    name=name,
                    prefix=key[:11],
                    digest=hashlib.sha256(key.encode()).hexdigest(),
                    window=now(),
                )
            )
            db.session.commit()
        response = app.make_response(
            render_template("developers.html", keys=keys.all(), issued=key)
        )
        response.headers.update(
            {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"}
        )
        return response

    @app.get("/api/v1/<dataset>")
    def open_data(dataset):
        if dataset not in ("venues", "market-categories", "club-categories"):
            return {"error": "Unknown dataset"}, 404
        raw = request.headers.get("Authorization", "")
        if not raw.startswith("Bearer fo_") or len(raw) > 100:
            return {"error": "Bearer token required"}, 401
        digest = hashlib.sha256(raw[7:].encode()).hexdigest()
        key = db.session.scalar(
            select(ApiKey)
            .join(a.User, ApiKey.owner == a.User.id)
            .where(ApiKey.digest == digest, a.User.is_suspended.is_(False))
        )
        if not key:
            return {"error": "Invalid token"}, 401
        clock = now()
        expired = ApiKey.window <= clock - timedelta(hours=1)
        result = db.session.execute(
            update(ApiKey)
            .where(
                ApiKey.id == key.id,
                ApiKey.digest == digest,
                expired | (ApiKey.hits < 120),
            )
            .values(
                hits=case((expired, 1), else_=ApiKey.hits + 1),
                window=case((expired, clock), else_=ApiKey.window),
            )
            .execution_options(synchronize_session=False)
        )
        db.session.commit()
        if not result.rowcount:
            return {"error": "Hourly limit reached"}, 429
        if dataset == "venues":
            q = request.args.get("q", "").casefold()[:80]
            rows = [
                {k: p.get(k) for k in ("id", "name", "category", "lat", "lng")}
                for p in PLACES.values()
                if q in p["name"].casefold()
            ]
        else:
            rows = sorted(
                a.MARKET_CATEGORIES
                if dataset == "market-categories"
                else a.COMMUNITY_CATEGORIES
            )
        return {"data": rows, "count": len(rows)}

    def member(cid):
        chat = db.get_or_404(a.Conversation, cid)
        if not a._conversation_member(cid) or (
            not chat.is_group
            and any(
                a.users_blocked_between(me.id, m.user_id)
                for m in chat.members
                if m.user_id != me.id
            )
        ):
            abort(403)
        return chat

    @app.route("/messages/<int:cid>/options", methods=["GET", "POST"])
    @login_required
    def chat_options(cid):
        member(cid)
        if request.method == "GET":
            targets = []
            for membership in a.ConversationMember.query.filter_by(user_id=me.id):
                chat = membership.conversation
                if chat.id == cid:
                    continue
                if chat.is_group:
                    label = chat.title or "Group"
                else:
                    other = next(
                        (m.user for m in chat.members if m.user_id != me.id), None
                    )
                    if not other or a.users_blocked_between(me.id, other.id):
                        continue
                    label = "@" + other.username
                targets.append([chat.id, label])
            return {"targets": targets}
        form = request.form
        op = form.get("op")
        if op in ("pin", "paper"):
            state = db.session.get(ChatState, (me.id, cid)) or ChatState(
                user=me.id, chat=cid
            )
            if op == "pin":
                state.pinned = not state.pinned
            elif form.get("paper") in ("plain", "dusk", "mint", "dots"):
                state.paper = form["paper"]
            db.session.add(state)
        else:
            message = a.Message.query.filter_by(
                id=form.get("mid", type=int), conversation_id=cid
            ).first_or_404()
            mark = db.session.get(Stamp, message.id)
            if op == "edit":
                if message.sender_id != me.id or not message.body:
                    abort(403)
                body = form.get("body", "").strip()
                if not 1 <= len(body) <= 2000:
                    abort(400)
                message.body = body
                mark = mark or Stamp(mid=message.id, chat=cid)
                mark.edited = True
                db.session.add(mark)
            elif op == "forward":
                if mark and mark.expires:
                    abort(403)
                target = member(form.get("target", type=int) or 0)
                if target.id == cid:
                    abort(400)
                db.session.add(
                    a.Message(
                        conversation_id=target.id,
                        sender_id=me.id,
                        body=message.body,
                        image_url=message.image_url,
                        audio_url=message.audio_url,
                    )
                )
                for person in target.members:
                    if person.user_id != me.id:
                        a.create_notification(
                            person.user_id,
                            me.id,
                            "message",
                            "conversation",
                            conversation_id=target.id,
                        )
            else:
                abort(400)
        db.session.commit()
        return {"ok": True}

    @app.post("/campus/history/clear")
    @login_required
    def clear_history():
        Watch.query.filter_by(user=me.id).update({"seen": None, "seconds": 0})
        db.session.commit()
        return redirect("/campus/reels?view=history")

    @app.route("/campus/reel/<int:pid>", methods=["GET", "POST"])
    @login_required
    def reel_tools(pid):
        post = a.Post.query.filter_by(id=pid, media_type="video").first_or_404()
        if post.author.is_suspended or a.users_blocked_between(me.id, post.user_id):
            abort(404)
        if request.method == "GET":
            comments = (
                a.Comment.query.filter(
                    a.Comment.post_id == pid,
                    a.Comment.user_id.not_in(a.blocked_user_ids_for(me.id)),
                )
                .order_by(a.Comment.id.desc())
                .limit(50)
            )
            return {
                "comments": [
                    {"author": r.author.username, "body": r.body} for r in comments
                ]
            }
        op = request.form.get("op")
        if op == "caption":
            if post.user_id != me.id:
                abort(403)
            saved = db.session.get(Subtitles, pid)
            if saved:
                return {"cues": saved.cues}
            if not a.GROQ_API_KEY or not cloud_video(post.media_url):
                return {"error": "Requires Groq and a Cloudinary video."}, 503
            try:
                url = post.media_url.split("#")[0].rsplit(".", 1)[0] + ".mp3"
                with a.urlopen(url, timeout=8) as source:
                    audio = source.read(10000001)
                if len(audio) > 10000000:
                    return {"error": "Audio exceeds 10 MB."}, 400
                result = a.Groq(
                    api_key=a.GROQ_API_KEY, timeout=25, max_retries=0
                ).audio.transcriptions.create(
                    file=("clip.mp3", audio),
                    model="whisper-large-v3-turbo",
                    response_format="verbose_json",
                )
                cues = [
                    dict(start=s["start"], end=s["end"], text=s["text"])
                    for segment in result.segments
                    for s in [
                        segment if isinstance(segment, dict) else segment.model_dump()
                    ]
                ]
                if not cues:
                    return {"error": "No speech detected."}, 422
                db.session.add(Subtitles(clip=pid, cues=cues))
                db.session.commit()
                return {"cues": cues}
            except Exception:
                db.session.rollback()
                return {
                    "error": "Unable to caption this clip. Check audio and service settings."
                }, 502
        record = db.session.get(Watch, (me.id, pid))
        if not record:
            record = Watch(user=me.id, clip=pid, seconds=0)
            db.session.add(record)
        if op == "watch":
            delta = min(30, max(0, request.form.get("seconds", 0, type=int)))
            if record.seen:
                delta = min(delta, max(0, int((now() - record.seen).total_seconds())))
            record.seen = now()
            record.seconds += delta
        elif op == "save":
            record.folder = request.form.get("folder", "").strip()[:40] or None
            bookmark = a.Bookmark.query.filter_by(user_id=me.id, post_id=pid).first()
            if record.folder and not bookmark:
                db.session.add(a.Bookmark(user_id=me.id, post_id=pid))
            if not record.folder and bookmark:
                db.session.delete(bookmark)
        else:
            abort(400)
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            return {"error": "Try again."}, 409
        return {"ok": True}
