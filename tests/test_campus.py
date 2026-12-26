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
