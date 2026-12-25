# Campus OS preview

Open `/campus` from the student feed. The existing feed and messaging URLs remain available. This change adds database tables through the existing startup hook. Use a separate preview database with the same schema as production. Existing sessions without a device record need a fresh login after deployment.

## Optional services

| Feature | Configuration | Behaviour without configuration |
| --- | --- | --- |
| Planner, PDF tutor, moderator suggestions | Existing GROQ_API_KEY and optional GROQ_MODEL | Manual planning and moderation work independently |
| Chat events | PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET and PUSHER_CLUSTER for a Channels app | The existing polling loop stays active |
| Web Push for messages | VAPID_PRIVATE_KEY in pywebpush format, matching VAPID_PUBLIC_KEY in base64url and VAPID_EMAIL | In-app notifications only |
| Authenticator app | CAMPUS_FACTOR_KEY, a persistent Fernet key, separate from Flask SECRET_KEY | Enrollment unavailable |

Keep secrets in server environment variables. A deployment with active authenticator users needs the original factor key. Back it up before enrollment. Users must back up their authenticator entries because there is no self-service recovery. An administrator should establish account recovery procedures before enabling enrollment. The code rejects reused time steps. After setup wait for a new code before signing in.

## How to review

1. Install requirements into an isolated Python 3.12 environment. Run `python -m unittest discover -s tests` in a separate process. The new tests use in-memory SQLite and injected service responses.
2. Check the phone layout and keyboard navigation. Use two demo accounts. Verify private tasks, club navigation, story visibility, co-author consent, Q&A review, session revocation and assignment reminders. Confirm a normal academic download works when browser cross-origin rules prevent direct saving.
3. Verify a small text PDF, a practice quiz, the grading predictor and a timed study room. Timetable reminders last while the planner tab remains open. Study rooms use the room creation timestamp and client clocks. Practice results are self-reported.
4. Verify private channel authorization with Pusher and message notification delivery on signed-in test devices. Web Push currently supports selected Chrome, Firefox and Apple endpoints, with up to 12 subscribed devices per message. The server sends pushes synchronously. Measure latency before enabling this on large groups.
5. Review platform privacy. Anonymous posts retain an author for moderators. Close friends restricts in-app discovery, while direct Cloudinary media links can be forwarded. Project publishing explicitly creates a public web page. Radar pins use the existing directory of public venues. Academic Wrapped uses creation dates for the selected period.
6. Confirm the dashboard under an existing admin account. Insights sample non-error requests and collect server errors without request bodies. Review the deletion and backup policy for the new tables before rollout.

The food directory uses active food listings. Gigs, events and scholarship notices are student submissions. Vendor sales figures use prices of listings marked sold. There is no payment processing or verification of transactions.
