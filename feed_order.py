"""Bounded, deterministic ordering for the campus feed."""
import re
from collections import Counter
from math import log2


def personalize(posts, viewer, follows, affinity, now):
    """Sort a preloaded candidate list without doing any database work."""
    interests = [re.compile(r'(?<!\w)' + re.escape(topic.strip().casefold().lstrip('#')) + r'(?!\w)')
                 for topic in (viewer.interests or '').split(',')[:8]
                 if topic.strip().lstrip('#')]
    scores, reasons = {}, {}
    for p in posts:
        age = max(0, (now - p.created_at).total_seconds() / 3600)
        own = p.user_id == viewer.id
        signals = []
        if not own:
            if p.user_id in follows:
                signals.append((18, 'Following'))
            if p.author.department and p.author.department.strip().casefold() == viewer.department.strip().casefold():
                signals.append((10, 'Your department'))
            if p.author.level and p.author.level == viewer.level:
                signals.append((4, 'Your level'))
            hits = sum(bool(pattern.search(p.body.casefold())) for pattern in interests)
            if hits:
                signals.append((min(22, 15 + 4 * (hits-1)), 'Your interests'))
            if affinity.get(p.user_id):
                signals.append((min(14, 3 * affinity[p.user_id]), 'Recent interactions'))
        # A long thread from one person counts once. Cap the popularity boost.
        people = {row.user_id for group in (p.comments,p.likes,p.reposts,p.bookmarks) for row in group}
        people.discard(p.user_id)
        people.discard(viewer.id)
        popularity = min(15, 4 * log2(1 + len(people)))
        scores[p.id] = (28 + sum(weight for weight,_ in signals) + popularity) / (1 + age/30)
        if own and age < .5:
            scores[p.id] += 60
        reasons[p.id] = 'Your post' if own else max(signals, default=(0, 'Campus feed'))[1]

    # Re-rank at most 50 items. Reduce consecutive authors and repeated captions.
    remaining = list(posts)
    recent, captions = [], Counter()
    keys = {p.id:' '.join(p.body.casefold().split()) for p in posts}
    def priority(p):
        repeated = captions[keys[p.id]] if len(keys[p.id]) >= 12 else 0
        penalty = 1 + recent[-4:].count(p.user_id)*.5 + repeated*2
        if recent and recent[-1] == p.user_id:
            penalty += 1.4
        return scores[p.id]/penalty, p.created_at, p.id
    posts.clear()
    while remaining:
        best = max(remaining, key=priority)
        posts.append(best)
        remaining.remove(best)
        recent.append(best.user_id)
        captions[keys[best.id]] += 1
    return reasons
