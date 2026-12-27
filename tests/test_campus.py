"""Run with python -m unittest discover -s tests in an isolated process."""
import os
import time
import unittest
from datetime import timedelta
from unittest.mock import patch
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.hashes import SHA1
from cryptography.hazmat.primitives.twofactor.totp import TOTP

os.environ.update(DATABASE_URL='sqlite://',SECRET_KEY=os.urandom(32).hex(),CAMPUS_FACTOR_KEY=Fernet.generate_key().decode())
os.environ.pop('VERCEL',None)
import app as a
import campus as hub


class CampusTests(unittest.TestCase):
    def test_reel_preview_and_login(self):
        with a.app.app_context():
            a.db.session.add(a.Post(user_id=2,body='Secret clip caption',media_type='video',media_url='/private.mp4'))
            a.db.session.commit()
        guest = a.app.test_client()
        for path in ('/s/reel/1','/campus/reels?clip=1'):
            r = guest.get(path)
            self.assertEqual(r.status_code,200)
            self.assertIn(b'reel-preview.jpg',r.data)
            self.assertIn(b'/login?reel=1',r.data)
            self.assertNotIn(b'Secret clip',r.data)
            self.assertNotIn(b'private.mp4',r.data)
        self.assertIn(b'/login?reel=1',guest.get('/login?reel=1').data)
        login = guest.post('/login?reel=1',data=dict(identifier='alpha',password='demo'))
        target = guest.get(login.location)
        self.assertTrue(target.location.endswith('/campus/reels?clip=1#reel-1'))
        self.assertIn(b'Secret clip caption',guest.get(target.location).data)
        with a.app.app_context():
            a.db.session.add(a.UserBlock(blocker_id=2,blocked_id=1))
            a.db.session.commit()
        self.assertNotIn(b'Secret clip caption',guest.get(target.location).data)

    def test_feed_order_and_diversity(self):
        with a.app.app_context():
            viewer = a.User.query.filter_by(username='alpha').one()
            viewer.interests = 'music, coding'
            now = a.utcnow()
            for author, text, hours in [(2,'Old coding',144),(2,'Coding one',2),
                                        (2,'Coding two',1),(3,'Fresh topic',0)]:
                a.db.session.add(a.Post(user_id=author,body=text,created_at=now-timedelta(hours=hours)))
            a.db.session.commit()
        feed = self.one.get('/dashboard').data
        self.assertIn(b'Your interests',feed)
        self.assertLess(feed.index(b'Coding two'),feed.index(b'Fresh topic'))
        self.assertLess(feed.index(b'Fresh topic'),feed.index(b'Coding one'))
        self.assertLess(feed.index(b'Coding one'),feed.index(b'Old coding'))
        latest = self.one.get('/dashboard?feed=latest').data
        self.assertLess(latest.index(b'Fresh topic'),latest.index(b'Coding two'))

    def test_shared_post_privacy_and_login(self):
        with a.app.app_context():
            a.db.session.add(a.Post(user_id=2,body='Students only example',created_at=a.utcnow()-timedelta(days=10)))
            a.db.session.flush()
            a.db.session.add_all(a.Post(user_id=3,body='New post') for _ in range(51))
            a.db.session.commit()
        guest = a.app.test_client()
        preview = guest.get('/s/post/1')
        self.assertIn(b'og:image',preview.data)
        self.assertIn(b'campus-preview.jpg',preview.data)
        self.assertNotIn(b'Students only example',preview.data)
        self.assertNotIn(b'bravo',preview.data)
        self.assertIn(b'/login?shared=1',guest.get('/login?shared=1').data)
        login = guest.post('/login?shared=1',data=dict(identifier='alpha',password='demo'))
        self.assertTrue(login.location.endswith('/s/post/1'))
        target = guest.get(login.location)
        self.assertTrue(target.location.endswith('/dashboard?shared=1#post-1'))
        page = guest.get(target.location).data
        self.assertIn(b'Students only example',page)
        self.assertIn(b'https://wa.me/?text=',page)
        self.assertEqual(guest.get('/dashboard?shared=9999').status_code,404)
        with a.app.app_context():
            a.db.session.get(a.User,2).is_suspended=True
            a.db.session.commit()
        self.assertEqual(guest.get('/dashboard?shared=1').status_code,404)
        with a.app.app_context():
            a.db.session.get(a.User,2).is_suspended=False
            a.db.session.add(a.UserBlock(blocker_id=2,blocked_id=1))
            a.db.session.commit()
        self.assertEqual(guest.get('/dashboard?shared=1').status_code,404)

    def test_admin_registrations(self):
        from datetime import datetime
        self.assertEqual(self.two.get('/admin').status_code, 403)
        self.assertNotEqual(a.app.test_client().get('/admin').status_code, 200)
        form = dict(full_name='Demo Student', username='new_student', email='new@example.org',
                    level='200', department=next(iter(a.DEPARTMENTS)),
                    password='ExamplePass987!', confirm_password='ExamplePass987!')
        guest = a.app.test_client()
        self.assertEqual(guest.post('/register', data=form).status_code, 302)
        guest.post('/register', data=form)
        with a.app.app_context():
            self.assertEqual(a.Registration.query.count(), 1)
            midnight = datetime(2026, 12, 26, 23)
            a.Registration.query.one().registered_at = midnight
            other = a.User.query.filter_by(username='bravo').one()
            a.db.session.add(a.Registration(user_id=other.id, registered_at=midnight-timedelta(seconds=1)))
            a.db.session.commit()
        with patch.object(a, 'ADMIN_USERNAMES', {'alpha'}), patch.object(a, 'utcnow', return_value=datetime(2026, 12, 27, 9)):
            today = self.one.get('/admin?period=today')
            self.assertIn(b'27 Dec 2026', today.data)
            self.assertIn(b'00:00 WAT', today.data)
            self.assertIn(b'1 matching', today.data)
            self.assertIn(b'23:59 WAT', self.one.get('/admin?period=yesterday').data)
            self.assertIn(b'2 matching', self.one.get('/admin?period=unknown').data)

    def setUp(self):
        self.ctx=a.app.app_context()
        self.ctx.push()

        a.app.config.update(TESTING=True,WTF_CSRF_ENABLED=False)
        a.db.create_all()
        self.addCleanup(self.cleanup_db)
        for name in ('alpha','bravo','charlie'):
            a.db.session.add(a.User(username=name,full_name=name,email=name+'@example.org',
                password_hash=a.generate_password_hash('demo'),level='200',department='SEN'))
        a.db.session.commit()
        self.ctx.pop()
        self.one=self.login('alpha')
        self.two=self.login('bravo')

    def cleanup_db(self):
        with a.app.app_context():
            a.db.drop_all()

    def login(self,name):
        c=a.app.test_client()
        self.assertEqual(c.post('/login',data=dict(identifier=name,password='demo')).status_code,302)
        return c

    def change(self,c,op,**values):
        return c.post('/campus/action/home',data=dict(op=op,**values))

    def test_private_and_public(self):
        self.change(self.one,'task',title='private deadline',when='2030-05-06T08:00')
        self.assertNotIn(b'private deadline',self.two.get('/campus/plan').data)
        self.assertEqual(self.change(self.two,'remove',id=1).status_code,403)
        self.assertIn(b'private deadline',self.one.get('/campus/plan').data)
        self.change(self.one,'project',title='demo portfolio',url='https://example.org')
        self.assertIn(b'demo portfolio',a.app.test_client().get('/showcase/alpha').data)
        self.assertEqual(self.two.get('/campus/admin').status_code,404)

    def test_circle(self):
        with a.app.app_context():
            story=a.Story(user_id=1,media_url='https://res.cloudinary.com/secret.jpg',
                          public_id='demo',media_type='image',expires_at=a.utcnow()+timedelta(hours=1))
            a.db.session.add(story)
            a.db.session.flush()
            a.db.session.add(hub.PrivateStory(story=story.id))
            a.db.session.commit()
        self.assertNotIn(b'secret.jpg',self.two.get('/dashboard').data)
        self.change(self.one,'friend',title='bravo')
        self.assertIn(b'secret.jpg',self.two.get('/dashboard').data)
        self.change(self.one,'unfriend',id=2)
        self.assertEqual(self.two.post('/stories/1/view').status_code,404)

    def test_approval(self):
        self.change(self.one,'invite',title='bravo',details='a shared idea')
        third=self.login('charlie')
        self.assertEqual(self.change(third,'accept',id=1).status_code,403)
        self.assertNotIn(b'a shared idea',third.get('/campus/social').data)
        self.change(self.two,'accept',id=1)
        self.assertIn(b'a shared idea',third.get('/campus/social').data)
        self.change(self.one,'question',details='a private question')
        self.assertNotIn(b'a private question',third.get('/campus/social').data)
        self.assertEqual(self.change(self.two,'approve',id=2).status_code,403)
        with patch.object(a,'ADMIN_USERNAMES',{'bravo'}):
            self.change(self.two,'approve',id=2)
        self.assertIn(b'a private question',third.get('/campus/social').data)
        self.change(third,'report',id=2)
        self.assertNotIn(b'a private question',self.one.get('/campus/social').data)

    def test_device_and_otp(self):
        other=self.login('alpha')
        with a.app.app_context():
            row=hub.Device.query.order_by(hub.Device.id.desc()).first()
        self.assertEqual(self.change(self.two,'revoke',id=row.id).status_code,404)
        self.change(self.one,'revoke',id=row.id)
        self.assertEqual(other.get('/campus').status_code,302)
        self.change(self.one,'factor',password='demo')
        with a.app.app_context():
            secret=hub.factor_key().decrypt(a.db.session.get(hub.Factor,1).secret)
        otp=TOTP(secret,6,SHA1(),30)
        clock=int(time.time())
        with patch.object(hub.time,'time',return_value=clock):
            code=otp.generate(clock).decode()
            self.change(self.one,'confirm',password='demo',code=code)
            c=a.app.test_client()
            for value in ('',code):
                self.assertEqual(c.post('/login',data=dict(identifier='alpha',password='demo',otp=value)).status_code,401)
        with patch.object(hub.time,'time',return_value=clock+30):
            self.assertEqual(c.post('/login',data=dict(identifier='alpha',password='demo',otp=otp.generate(clock+30).decode())).status_code,302)

    def test_workflows(self):
        for op in ('room','lecture','event','activity','connect','gig','opportunity','task'):
            self.change(self.one,op,title='Coding',when='2031-01-02T10:30',place='mp-01')
        self.change(self.two,'connect',title='coding')
        self.change(self.two,'join',id=1)
        self.change(self.two,'rsvp',id=3)
        self.assertIn(b'1 joined',self.two.get('/campus/rooms').data)
        self.assertIn(b'Cancel RSVP',self.two.get('/campus/events').data)
        self.assertIn(b'@alpha',self.two.get('/campus/work').data)
        self.assertTrue(self.two.get('/campus/radar').json)
        self.change(self.one,'widgets',order=['Pulse','Planner'])
        self.change(self.one,'score',title='CBT',total=5,correct=4)
        self.change(self.one,'style',title='iris')
        with patch.object(a,'ADMIN_USERNAMES',{'alpha'}):
            for page in hub.PAGES:
                self.assertEqual(self.one.get('/campus/'+page).status_code,200,page)

    def test_chat_permissions_and_fallback(self):
        with a.app.app_context():
            chat=a.Conversation(creator_id=1)
            a.db.session.add(chat)
            a.db.session.flush()
            for uid in [1,2]:
                a.db.session.add(a.ConversationMember(conversation_id=chat.id,user_id=uid))
            a.db.session.commit()
        self.assertEqual(self.one.get('/messages/1').status_code,200)
        with patch.object(hub,'pusher') as service:
            service.return_value.authenticate.return_value={'auth':'stub'}
            form=dict(channel_name='private-chat-1',socket_id='1.2')
            self.assertEqual(self.login('charlie').post('/campus/live',data=form).status_code,403)
            self.assertEqual(self.two.post('/campus/live',data=form).status_code,200)
            service.return_value.trigger.side_effect=RuntimeError('offline')
            with patch.dict(os.environ,{'VAPID_PRIVATE_KEY':''}):
                self.one.post('/messages/1',data={'body':'hello'})
            self.assertEqual(self.two.get('/messages/1/poll').json['messages'][0]['body'],'hello')

    def test_ai_context_and_limits(self):
        import io
        self.change(self.one,'lecture',title='Alpha timetable',when='2030-04-01T09:30')
        self.change(self.two,'task',title='Bravo deadline',when='2030-04-02T09:30')
        with patch.object(a,'GROQ_API_KEY','stub'),patch.object(hub,'ai',return_value='ok') as ai:
            response=self.one.post('/campus/ask',data={'mode':'planner','question':'Today?'})
            self.assertEqual(response.json['answer'],'ok')
            self.assertIn('Alpha timetable',ai.call_args.args[-1])
            self.assertNotIn('Bravo deadline',ai.call_args.args[-1])
            response=self.one.post('/campus/ask',data={'mode':'pdf','question':'Why?','pdf':(io.BytesIO(b'not a pdf'),'x.pdf')})
            self.assertEqual(response.status_code,400)

    def test_reel_links_and_reactions(self):
        with a.app.app_context():
            for n in range(31):
                a.db.session.add(a.Post(user_id=1, body=f'Clip {n}', media_type='video',
                                        media_url=f'/static/uploads/clip{n}.mp4'))
            a.db.session.commit()
            first = a.Post.query.filter_by(body='Clip 0').one().id
            with a.app.test_request_context():
                like_url = a.url_for('toggle_like', post_id=first)
        path = f'/campus/reels?clip={first}'
        self.assertNotIn(b'clip0.mp4', self.two.get('/campus/reels').data)
        self.assertIn(b'clip0.mp4', self.two.get(path).data)
        result = self.two.post(like_url, headers={'X-Requested-With': 'XMLHttpRequest'})
        self.assertTrue(result.json['liked'])
        self.assertIn(b'aria-pressed="true"', self.two.get(path).data)
        with a.app.app_context():
            a.db.session.get(a.User, 1).is_suspended = True
            a.db.session.commit()
        self.assertNotIn(b'clip0.mp4', self.two.get(path).data)

    def test_developer_keys(self):
        import re
        from plus import ApiKey
        path = '/api/v1/venues'
        self.assertEqual(self.one.get(path).status_code, 401)
        response = self.one.post('/developers', data={'name': 'Campus map'})
        key = re.search(r'id="issued">([^<]+)', response.text)[1]
        self.assertNotIn(key, self.one.get('/developers').text)
        headers = {'Authorization': 'Bearer ' + key}
        data = self.two.get(path,headers=headers).json
        self.assertEqual(set(data['data'][0]), {'name','id','lat','lng','category'})
        self.assertEqual(self.two.get('/api/v1/messages', headers=headers).status_code,404)
        self.two.post('/developers',data={'revoke':1})
        self.assertEqual(self.two.get(path,headers=headers).status_code,200)
        with a.app.app_context():
            a.db.session.get(ApiKey,1).hits=120
            a.db.session.commit()
        self.assertEqual(self.two.get(path,headers=headers).status_code,429)
        self.one.post('/developers',data={'revoke':1})
        self.assertEqual(self.two.get(path,headers=headers).status_code,401)

    def test_chat_tools(self):
        from plus import Stamp, now
        with a.app.app_context():
            for uid in (2,3):
                chat=a.Conversation(creator_id=1)
                a.db.session.add(chat)
                a.db.session.flush()
                for u in (1,uid):
                    a.db.session.add(a.ConversationMember(conversation_id=chat.id,user_id=u))
            a.db.session.commit()
        path='/messages/1/options'
        self.one.post('/messages/1',data={'body':'first'})
        self.one.post('/messages/1',data={'body':'expires','lifetime':'3600'})
        self.assertEqual(self.two.post(path,data=dict(op='edit',mid=1,body='other')).status_code,403)
        self.one.post(path,data=dict(op='edit',mid=1,body='new'))
        self.assertEqual(self.two.get('/messages/1/poll').json['stamps']['1']['body'],'new')
        self.assertEqual(self.two.post(path,data=dict(op='forward',mid=1,target=2)).status_code,403)
        self.assertEqual(self.one.post(path,data=dict(op='forward',mid=2,target=2)).status_code,403)
        self.assertEqual(self.one.post(path,data=dict(op='forward',mid=1,target=2)).status_code,200)
        self.assertIn('new',self.one.get('/messages/2/poll').text)
        self.one.post(path,data=dict(op='pin'))
        self.assertIn('data-pinned="true"',self.one.get('/messages').text)
        self.assertNotIn('data-pinned="true"',self.two.get('/messages').text)
        with a.app.app_context():
            a.db.session.get(Stamp,2).expires=now()-timedelta(minutes=1)
            a.db.session.commit()
        self.assertNotIn('expires',self.two.get('/messages/1/poll').text)

    def test_collections_and_stats(self):
        with a.app.app_context():
            a.db.session.add(a.Post(user_id=1,body='Campus clip',media_type='video',media_url='/static/uploads/test.mp4'))
            a.db.session.commit()
        path='/campus/reel/1'
        self.assertEqual(self.two.post(path,data=dict(op='caption')).status_code,403)
        self.two.post(path,data=dict(op='save',folder='Classes'))
        self.assertIn('Campus clip',self.two.get('/campus/reels?view=saved&folder=Classes').text)
        self.assertNotIn('Campus clip',self.one.get('/campus/reels?view=saved').text)
        self.two.post(path,data=dict(op='watch',seconds=6))
        self.assertIn('6s watched',self.one.get('/campus/reels?view=mine').text)
        self.assertNotIn('6s watched',self.two.get('/campus/reels').text)
        self.two.post('/campus/history/clear')
        self.assertNotIn('Campus clip',self.two.get('/campus/reels?view=history').text)

    def test_cloud_edits(self):
        import plus
        url='https://res.cloudinary.com/demo/video/upload/clip.mp4'
        with a.app.test_request_context(method='POST',data={'cut_start':'1','cut_end':'7','cover':'2'}):
            value=plus.trim(url,{'duration':9})
            self.assertIn('so_1.000,eo_7.000',value)
            self.assertTrue(value.endswith('#cover=1.000'))
        with a.app.test_request_context(method='POST',data={'cut_start':'9','cut_end':'6'}):
            with self.assertRaises(ValueError):
                plus.trim(url,{'duration':10})
