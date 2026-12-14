# FUNAAB ONE 🌿

### One Campus. One Community. One Platform.

**FUNAAB ONE** is a student-focused social networking and campus community platform built for students of the Federal University of Agriculture, Abeokuta (FUNAAB). It brings campus social interaction, student discovery, private messaging, communities, academic resources, marketplace listings, entertainment, AI assistance, digital identity, personalization, and real-time voice communication into one web platform.

- **Live website:** https://funaab-one.vercel.app/
- **Application:** Flask (Python)
- **Database:** SQLAlchemy with PostgreSQL/Supabase support
- **Deployment:** Vercel
- **Media storage:** Cloudinary
- **Real-time audio:** LiveKit

---

## Android app

The Android wrapper uses [Capacitor](https://capacitorjs.com/) to open the live FUNAAB ONE Vercel deployment inside an Android app:

- **Android package:** `com.funaabone.app`
- **App name:** `FUNAAB ONE`
- **Live URL:** `https://funaab-one.vercel.app/`
- **Backend:** All API requests, environment variables, database access, uploads, and real-time services remain hosted on Vercel.

Build the debug APK from a machine with Node.js and Android Studio:

```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

> **Project status note:** This README documents features found in the inspected FUNAAB ONE project package. Some capabilities are available in the current codebase but depend on external service credentials or deployment configuration. A separate roadmap section lists ideas discussed for future development; those ideas should not be interpreted as already implemented.

---

# Table of Contents

1. [Product Overview](#-product-overview)
2. [Feature Catalogue](#-feature-catalogue)
   - [Accounts and Profiles](#1-accounts-and-profiles)
   - [Social Feed](#2-social-feed)
   - [Stories](#3-stories)
   - [Search and Student Discovery](#4-search-and-student-discovery)
   - [Messaging and Conversations](#5-messaging-and-conversations)
   - [Calls and Live Audio](#6-calls-and-live-audio)
   - [Communities](#7-communities)
   - [Academic Resources](#8-academic-resources)
   - [Marketplace](#9-student-marketplace)
   - [Digital ID and QR](#10-digital-id-and-qr)
   - [Personalization Studio](#11-personalization-studio)
   - [Notifications](#12-notifications)
   - [FUNAAB AI](#13-funaab-ai)
   - [Music](#14-music-integration)
   - [Arcade](#15-arcade-and-games)
   - [Bookmarks](#16-bookmarks)
   - [Safety and Moderation](#17-safety-and-moderation)
   - [Administration](#18-administration)
   - [Responsive Experience and Video](#19-responsive-experience-and-media)
4. [Technology Stack](#technology-stack)
5. [Architecture](#architecture)
6. [Project Structure](#project-structure)
7. [Environment Configuration](#environment-configuration)
8. [Local Development Setup](#local-development-setup)
9. [Database and Data Model Notes](#database-and-data-model-notes)
10. [LiveKit Calls & Live Setup](#livekit-calls--live-setup)
11. [Deployment on Vercel](#deployment-on-vercel)
12. [Security and Privacy](#security-and-privacy)
13. [Testing Checklist](#testing-checklist)
14. [Known Limitations](#known-limitations)
15. [Future Product Roadmap](#future-product-roadmap)
16. [Contributing](#contributing)
17. [Project Vision](#project-vision)

---

# 🌍 Product Overview

FUNAAB ONE is designed as a connected digital campus. Rather than separating social networking, student communication, academic resources, and campus utilities across different services, the platform provides a shared experience with one student account.

The platform is organized around these pillars:

| Pillar | Purpose |
|---|---|
| Social | Posts, stories, profiles, likes, comments, reposts and bookmarks |
| Communication | Direct messages, group conversations, voice calls and live audio rooms |
| Community | Student-created communities and discussions |
| Academics | Academic materials and student-to-student resource sharing |
| Commerce | Student marketplace listings and seller contact |
| Identity | Shareable Digital ID and QR code |
| Intelligence | FUNAAB AI assistant and smart feed |
| Personalization | Themes, layout preferences, routines and notification preferences |
| Entertainment | Music discovery and browser-based arcade games |
| Trust and safety | Reporting, blocking, moderation and account administration |

# ✨ Feature Catalogue

## 1. Accounts and Profiles

FUNAAB ONE provides student accounts and profile pages.

### Account capabilities
- Student registration and login.
- Logout using a protected POST action.
- Password hashing through the application's authentication stack.
- Session-based authentication.
- Profile editing.
- Profile picture upload.
- Profile cover image upload.
- Department and level information on student profiles.
- Account-specific content and interactions.

### Profile and social graph
- Public student profile pages.
- Follow and unfollow other students.
- Followers and following information.
- Profile post timeline.
- Pinned profile posts.
- Links to a student's Digital ID.
- Voice-call entry point from supported profile views.
- Block and report actions.

Profiles are intended to help students discover one another and establish a recognizable presence within the FUNAAB ONE community.

## 2. Social Feed

The dashboard is the main social stream.

### Publishing
- Create text-based posts.
- Share image and video posts.
- Upload media through the application's media upload flow.
- Edit eligible posts.
- Delete posts.
- Repost content.
- Pin and unpin supported posts on a profile.

### Engagement
- Like and unlike posts.
- Comment on posts.
- Delete eligible comments.
- Reply and interact through supported comment flows.
- Vote in supported post polls.
- Bookmark and remove bookmarks.
- Report posts that violate platform rules.

### Feed modes
The feed includes two modes:

- **For You:** ranks a bounded set of eligible recent posts using signals available in the application, such as follow relationships, department/level relevance, prior engagement with authors, post engagement and freshness.
- **Latest:** presents posts in chronological order.

The recommendation system uses existing application data. It does not imply that the platform currently tracks every possible recommendation signal, such as detailed dwell time.

## 3. Stories

The platform includes a stories experience.

- Upload/create a story using the supported media flow.
- View stories from the dashboard experience.
- Record story views.
- Delete a story owned by the current user.
- Use signed upload support for eligible media uploads.

Story availability and presentation depend on the account and current story data.

## 4. Search and Student Discovery

Students can find other people and content through discovery tools.

- Student directory / Find Students page.
- Search students by available profile information.
- General platform search.
- Search suggestions endpoint for interactive search experiences.
- Open student profiles from search results.
- Follow students from supported discovery/profile surfaces.

Search results are limited to the data and searchable fields implemented by the application.

## 5. Messaging and Conversations

FUNAAB ONE includes private and group messaging.

### Direct messages
- Start a conversation with another student.
- Open an existing conversation.
- Send messages.
- View conversation history.
- Poll for new messages while the conversation is open.
- See typing status where available.
- React to supported messages.
- Delete eligible messages.

### Group conversations
- Create group conversations.
- Customize group details.
- Add members.
- View group conversations.
- Participate in group message threads.

### Messaging indicators
- Unread message counts.
- Navigation badges.
- Message notifications through the notification system.
- Conversation inbox with recent-message summaries.

The application uses authenticated conversation membership checks so users must belong to a conversation to access its protected content.

## 6. Calls and Live Audio

FUNAAB ONE Calls & Live adds voice communication using **LiveKit** and browser audio capabilities. The feature is voice-only: it does not provide video calling or call recording.

### 6.1 Private one-to-one voice calls
- Start a voice call from a supported student profile or direct conversation.
- Create a call invitation for the intended recipient.
- Poll for incoming call invitations while signed in.
- Accept or decline an incoming call.
- Open the active call screen.
- Join the LiveKit audio room after authorization.
- Mute or unmute the local microphone using the call interface.
- End the call.
- Check call status through the application.

Incoming-call prompts rely on an active signed-in browser session. They are not native push notifications and cannot ring a browser that is fully closed.

### 6.2 Public Live audio rooms
Public Live rooms are designed for campus-wide audio conversations.

- A signed-in student can create a public Live room.
- Other signed-in FUNAAB ONE users can discover and join an active public room.
- Listeners join without microphone publishing permission.
- The host can speak.
- A listener can request permission to speak.
- The host can approve or reject a speaking request.
- Approved speakers can publish microphone audio.
- The room displays participant information and roles.
- The host can end the room.
- Participants can leave a room.

**Public room permission rule:** anyone signed into FUNAAB ONE can listen, while only the host and approved speakers can publish microphone audio.

### 6.3 Group voice rooms
Group voice rooms support both public and private visibility.

- Create a group voice room with a title and optional description.
- Choose public or private visibility.
- Invite FUNAAB ONE usernames to private rooms.
- Join a public room while it is active.
- Join a private room when invited/authorized.
- View current participants.
- Request microphone access when joining as a listener.
- Host approves or rejects speaking requests.
- Leave the room.
- The host can end the room.

### 6.4 Audio security model
- LiveKit credentials are kept on the server in environment variables.
- The browser receives a short-lived participant token from the authenticated backend.
- Tokens are generated with permissions based on the user's call or room role.
- Listener tokens do not grant microphone publishing.
- Host and approved speaker roles determine publishing rights.
- No camera interface or recording grant is part of this implementation.

### 6.5 Calls & Live requirements
- LiveKit Cloud project or compatible LiveKit server.
- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`.
- HTTPS in deployed environments.
- Browser microphone permission.
- A separate signed-in account/device is recommended for end-to-end testing.

See [LiveKit Calls & Live Setup](#livekit-calls--live-setup).

## 7. Communities

Communities provide topic- or interest-based spaces for students.

- Browse available communities.
- Create a community through the supported community flow.
- Open a community detail page.
- Join a community.
- Leave a community.
- Publish community posts.
- Comment on community posts.
- Delete eligible community comments.
- Report community posts and comments.

Communities can support academic, departmental, hobby, entertainment and general campus interests.

## 8. Academic Resources

The Academics area supports student-to-student academic resource sharing.

- Browse academic materials.
- Upload/share supported academic documents.
- Validate supported document types before accepting eligible uploads.
- View material information and uploader details.
- Download available academic materials.

Students should only upload materials they have permission to share. The platform should not be used to distribute copyrighted or restricted material without authorization.

## 9. Student Marketplace

The marketplace allows students to list items and connect with potential buyers.

### Listings
- Create marketplace listings.
- Upload listing images through the configured media storage flow.
- Browse available listings.
- Search/filter listings using supported page controls.
- View listing details and seller information.

### Seller management
- Mark a listing as sold.
- Reopen an eligible listing.
- Delete an eligible listing.

### Buyer contact
- Contact sellers through the supported student communication flow.

The marketplace is a student-to-student listing feature. It should not be interpreted as an escrow or payment-processing service unless a separate payment system is added.

## 10. Digital ID and QR

The Digital ID feature creates a shareable FUNAAB ONE community identity card.

### Signed-in Digital ID
- Open the authenticated `/digital-id` page.
- View the user's Digital ID card.
- Display the student's public profile identity details.
- Generate and display a QR code for the public ID page.
- Copy the share link.
- Use the device's native share capability when available.
- Print the card or use the browser print dialog to save it as PDF.

### Public Digital ID
- Public share page at `/id/<username>`.
- QR image endpoint at `/id/<username>/qr.svg`.
- QR code is generated server-side as SVG with high error correction.

### Privacy boundary
The public card is designed to display the student's full name, username, department, level and profile picture when available. It is a **FUNAAB ONE community identity**, not an official university-issued student ID. It must not be presented as proof of official university enrollment or used to expose private account data.

## 11. Personalization Studio

The Personalization Studio lets each user customize supported aspects of the interface.

### Themes and appearance
- Emerald theme.
- AMOLED theme.
- Light theme.
- Violet theme.
- Ocean theme.
- Midnight theme.
- Custom accent color.
- Custom font preference.
- Interface density preference.
- Reduced-motion preference.

### Home screen and navigation
- Show or hide supported home sections such as stories and composer.
- Configure supported navigation shortcuts.
- Adjust supported profile presentation options, including profile frame/card shape.

### Modes and routines
- Manual modes.
- Study, Night and Weekend routines.
- Routines are evaluated when the page loads and when the browser tab resumes.

### Notifications preferences
- Configure supported notification popup preferences.
- Quiet notification popup preference.
- Browser notification permission request where supported.
- Import/export personalization settings.
- Reset personalization settings.

### Storage note
The current personalization settings are browser-local preferences. They are not automatically synchronized across devices or browsers. Browser notification permission is not the same as server-side push delivery.

## 12. Notifications

FUNAAB ONE includes a centralized notification experience.

### Notification types
The application supports notifications for social and account activity such as:
- Likes.
- Comments and replies.
- Follows.
- Message activity.
- Other supported in-app events.

### Smart notification behavior
- Notification center page.
- Unread notification indicators.
- Polling endpoint for newly created notifications.
- Cursor-based polling to avoid replaying old notifications as new alerts.
- Initial bootstrap behavior to establish the current notification cursor.
- Unread count refresh even when no new notification arrives.
- Open notification action.
- Mark all notifications as read.

Smart notification popups operate while the authenticated page is open and polling is active. They should not be described as native push notifications.

## 13. FUNAAB AI

FUNAAB AI is the platform's AI conversational assistant.

- Dedicated AI assistant page.
- Chat interface.
- Backend chat endpoint.
- Groq API integration.
- Configurable Groq model through environment configuration.
- Chat session deletion through the supported endpoint.

AI responses depend on the configured provider, model availability, API quotas and network connectivity. AI output can be inaccurate and should be checked before relying on it for important academic, legal, financial or safety decisions.

## 14. Music Integration

The Music area integrates with Spotify's available API capabilities.

- Music discovery page.
- Search endpoint for music results.
- Spotify API access-token flow using configured application credentials.
- Music search and playback/discovery experience as supported by the current integration.

Spotify credentials and redirect configuration must be supplied through environment variables. Spotify API access and playback behavior may be subject to Spotify account, application, region and API policy requirements.

## 15. Arcade and Games

The Arcade page provides browser-based games and score submission endpoints.

Games currently represented in the project include:
- Reflex Rush.
- Arrow Master.
- Campus Runner.

The application includes score submission routes and server-side score validation rules for these games. Game availability and scoring behavior are defined by the current game templates and backend handlers.

## 16. Bookmarks

- Save posts for later.
- Remove posts from bookmarks.
- Open a dedicated bookmarks page.
- Review saved content through the authenticated account.

Bookmarks are account-specific.

## 17. Safety and Moderation

FUNAAB ONE includes user safety and content reporting controls.

### User controls
- Block another user.
- Unblock a user.
- View the blocked-users page.
- Report a user.
- Report a post.
- Report a comment.
- Report community posts and comments.

### Moderation workflows
- Safety reports page for authorized administrators.
- Review and resolve supported safety reports.
- Dismiss eligible post reports.
- Remove reported or inappropriate content through admin actions.

Blocking rules are also checked in relevant protected interactions, including voice communication access.

## 18. Administration

The admin area provides platform management functions for authorized administrators.

- Admin dashboard.
- User overview/management.
- Suspend a user.
- Restore a suspended user.
- Remove posts.
- Remove comments.
- Remove community posts.
- Remove community comments.
- Review safety reports.
- Resolve safety reports.
- Access administrative reporting pages.

Administrative routes require the appropriate authorization. Admin access should only be granted to trusted operators.

## 19. Responsive Experience and Media

### Responsive interface
- Responsive layout foundations for desktop, tablet and mobile.
- Mobile navigation and spacing adjustments.
- Flexible forms, dialogs, cards and media containers.
- Touch-friendly controls.
- Safe-area handling for supported mobile devices.
- Reduced-motion support.
- Overflow and narrow-screen safeguards.

### Video experience
The shared custom video player provides supported controls such as:
- Play and pause.
- Progress/seek control.
- Current time and duration.
- Volume and mute.
- Playback speed selection.
- Fullscreen.
- Picture-in-Picture where supported by the browser.
- Keyboard controls.
- Coordination to pause another enhanced video when a new one starts.

Actual media support depends on the browser, file format and device capabilities.

---

# 🧰 Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend language |
| Flask | Web application framework |
| Flask-Login | Session authentication |
| Flask-SQLAlchemy | ORM/database integration |
| SQLAlchemy | Database queries and models |
| Flask-WTF / CSRFProtect | CSRF protection |
| PostgreSQL | Production relational database |
| Supabase | Hosted PostgreSQL platform |
| HTML5 | Page structure |
| CSS3 | Responsive styling and themes |
| JavaScript | Frontend interactions and polling |
| Cloudinary | Image/video media storage |
| Groq API | AI assistant provider |
| Spotify API | Music discovery integration |
| LiveKit | Real-time voice communication |
| qrcode | Server-side QR generation |
| Vercel | Hosting and deployment |
| Git / GitHub | Source control |

# 🏗️ Architecture

FUNAAB ONE uses a Flask application as the main backend. The backend handles authentication, authorization, database operations, page rendering, and API endpoints. External services provide selected capabilities such as media storage, AI responses, music discovery and real-time audio transport.

```text
                         FUNAAB ONE
                              |
                     Browser / Frontend
                    HTML • CSS • JavaScript
                              |
                       Flask Application
                              |
        +---------------------+----------------------+
        |                     |                      |
   PostgreSQL             Cloudinary             External APIs
   / Supabase              Media                 Groq / Spotify
        |                                            |
        |                                         AI / Music
        |
   User, posts, messages,
   communities, listings,
   notifications, calls,
   voice rooms and more

                    Real-time voice media
                              |
                           LiveKit
```

### Calls & Live separation
Flask remains responsible for identity, authorization, call invitations, room records and token issuance. LiveKit transports the real-time audio. The LiveKit API secret must remain server-side.

# 📁 Project Structure

The following is a simplified view of the project:

```text
Funaab-One-main/
├── app.py
├── requirements.txt
├── vercel.json
├── .env.example
├── README.md
├── README_GITHUB_DEPLOYMENT.md
├── CALLS_LIVE_SETUP.md
├── DIGITAL_ID_UPDATE_NOTES.md
│
├── templates/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── profile.html
│   ├── edit_profile.html
│   ├── messages.html
│   ├── conversation.html
│   ├── calls_live.html
│   ├── voice_call.html
│   ├── voice_room.html
│   ├── communities.html
│   ├── community_detail.html
│   ├── academics.html
│   ├── marketplace.html
│   ├── digital_id.html
│   ├── public_digital_id.html
│   ├── personalization.html
│   ├── notifications.html
│   ├── ai_assistant.html
│   ├── music.html
│   ├── arcade.html
│   └── ...
│
└── static/
    ├── funaab-glass.css
    ├── funaab-video.js
    ├── funaab-calls.js
    ├── funaab-call-presence.js
    ├── funaab-smart-notifications.js
    ├── funaab-notifications.css
    ├── funaab-personalization.js
    ├── funaab-personalization.css
    └── ...
```

# ⚙️ Environment Configuration

Create a local `.env` file in the project root. Do not commit it.

The exact variables required depend on which integrations you enable. The following is a reference template; use the actual values from each provider's dashboard.

```env
# Flask
SECRET_KEY=replace_with_a_long_random_secret

# Database
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE

# Cloudinary media storage
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Groq AI
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b

# Spotify
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
SPOTIFY_REDIRECT_URI=

# LiveKit — server-side credentials
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
```

### Environment variable guidance
- Use a strong, unique `SECRET_KEY`.
- Use the exact database URL format expected by the deployed application.
- Keep provider secrets private.
- Do not add secrets to frontend JavaScript.
- Do not commit `.env`.
- Configure production secrets in Vercel Project Settings → Environment Variables.
- Keep `.env.example` limited to placeholders, never real credentials.

# 💻 Local Development Setup

## 1. Clone the repository

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
```

## 2. Create a virtual environment

macOS / Linux:

```bash
python3 -m venv venv
source venv/bin/activate
```

Windows:

```powershell
python -m venv venv
venv\Scripts\activate
```

## 3. Install dependencies

```bash
pip install -r requirements.txt
```

## 4. Configure environment variables

Create `.env` using the reference above and enter the credentials for services you intend to use.

## 5. Start the application

```bash
python app.py
```

Open:

```text
http://127.0.0.1:5000
```

Some browser capabilities, especially microphone access, require a secure context. Use HTTPS or localhost during development.

# 🗄️ Database and Data Model Notes

FUNAAB ONE uses SQLAlchemy models backed by the configured relational database.

The application stores platform records such as users, social content, relationships, conversations, messages, communities, academic materials, marketplace listings, notifications, AI sessions, game scores, reports and voice communication records.

### Calls & Live database additions
The Calls & Live update adds three tables through the application's existing `db.create_all()` startup path:

- `voice_call` — one-to-one call records and call status/timestamps.
- `voice_room` — public/private room metadata, host, room name and status.
- `voice_room_participant` — room membership, role and participant status.

The update is additive and does not intentionally replace existing tables. Confirm database backups and deployment behavior before applying future schema changes. For production systems with evolving schemas, a versioned migration workflow is preferable to relying indefinitely on `create_all()`.

# 🎙️ LiveKit Calls & Live Setup

1. Create a LiveKit Cloud project at https://cloud.livekit.io/ or configure a compatible LiveKit server.
2. Open the project settings and create an API key.
3. Copy the WebSocket URL, API key and API secret.
4. In Vercel, open the FUNAAB ONE project.
5. Navigate to **Settings → Environment Variables**.
6. Add the following variables:

| Variable | Value |
|---|---|
| `LIVEKIT_URL` | Project WebSocket URL, usually `wss://...` |
| `LIVEKIT_API_KEY` | LiveKit API key |
| `LIVEKIT_API_SECRET` | LiveKit API secret |

7. Apply the variables to the required Vercel environments.
8. Redeploy the application so the new environment values and Python dependency are available.
9. Sign in with two separate FUNAAB ONE accounts on two browsers/devices.
10. Test a private call, a public Live room, speaker approval and a group room.

### Important operational notes
- Never expose `LIVEKIT_API_SECRET` in browser code or GitHub.
- Microphone access requires browser permission.
- Use HTTPS for deployed testing.
- Incoming call alerts depend on a signed-in page remaining open and polling.
- Public room listeners are not allowed to publish audio until the host approves them.
- No recording feature is included in this version.
- Review LiveKit usage limits and pricing before a large public launch.

# ☁️ Deployment on Vercel

FUNAAB ONE is configured for Vercel deployment.

General deployment workflow:

1. Push the project files to the connected GitHub repository.
2. Open the existing FUNAAB ONE project in Vercel.
3. Confirm the correct GitHub repository and production branch are connected.
4. Configure all required environment variables.
5. Confirm the production database is reachable.
6. Confirm Cloudinary, Groq, Spotify and LiveKit credentials for the integrations being used.
7. Trigger a deployment or redeploy after environment variable changes.
8. Review Vercel build and function logs.
9. Test the deployed site using real student accounts.

Do not create a second Vercel project unless a separate environment is intentionally required. Preserve existing environment variables when updating the application.

# 🔐 Security and Privacy

Security is an ongoing responsibility. The project includes security-related controls such as:

- Password hashing through the authentication implementation.
- Login-protected routes for private account features.
- Role/ownership checks for protected operations.
- CSRF protection for applicable state-changing requests.
- Environment-based secret configuration.
- Server-side LiveKit token generation.
- Participant-specific audio publishing permissions.
- User blocking checks in relevant interactions.
- User and content reporting workflows.
- Admin authorization for moderation actions.
- Public Digital ID limited to selected profile information.

### Privacy principles
- Do not expose passwords, API secrets, database credentials or private messages.
- Do not place server-side secrets in frontend bundles.
- Obtain consent before sharing or publishing personal information.
- The current Calls & Live implementation does not include recording.
- A public Digital ID is a shareable community profile card, not an official university credential.

A production launch should include ongoing security review, dependency updates, abuse monitoring, backups, rate limiting and operational incident procedures.

# 🧪 Testing Checklist

Use this checklist after deploying a new package or changing configuration.

## Accounts and profiles
- [ ] Register a test account.
- [ ] Log in and log out.
- [ ] Edit profile information.
- [ ] Upload a profile picture.
- [ ] Follow and unfollow another account.
- [ ] Open a public profile.

## Social feed
- [ ] Create a text post.
- [ ] Create an image/video post.
- [ ] Like and unlike a post.
- [ ] Comment on a post.
- [ ] Repost a post.
- [ ] Bookmark and remove a bookmark.
- [ ] Vote in a poll.
- [ ] Test For You and Latest feed modes.

## Stories and messaging
- [ ] Create and view a story.
- [ ] Start a direct conversation.
- [ ] Send and react to messages.
- [ ] Create a group conversation.
- [ ] Add a group member.
- [ ] Verify unread message indicators.

## Calls & Live
- [ ] Start a private call from Account A to Account B.
- [ ] Accept the call on Account B.
- [ ] Verify two-way audio.
- [ ] Mute and unmute the microphone.
- [ ] End the call.
- [ ] Create a public Live room.
- [ ] Join as a listener from another account.
- [ ] Confirm the listener cannot publish audio before approval.
- [ ] Request to speak.
- [ ] Approve the speaker request from the host account.
- [ ] Confirm approved speaker audio works.
- [ ] Create a private group room and test invited access.
- [ ] End the room as host.

## Other platform areas
- [ ] Join and post in a community.
- [ ] Upload and download an academic material.
- [ ] Create and manage a marketplace listing.
- [ ] Open and share a Digital ID.
- [ ] Scan the Digital ID QR code.
- [ ] Change personalization settings.
- [ ] Verify notification polling and unread counts.
- [ ] Test FUNAAB AI with valid provider credentials.
- [ ] Test music search with valid Spotify credentials.
- [ ] Play the available arcade games.
- [ ] Test report/block workflows with test accounts.
- [ ] Test mobile and desktop layouts.

# ⚠️ Known Limitations

The following limitations are important to understand:

1. **Incoming calls:** alerts are polled while a signed-in page is open; they are not native push notifications.
2. **Personalization sync:** personalization preferences are browser-local and do not automatically sync between devices.
3. **Browser notifications:** requesting browser notification permission does not itself implement server push delivery.
4. **Calls & Live:** voice-only; no video calling and no recording in this version.
5. **Live room discovery:** room availability is based on the current application's room records and page/API behavior.
6. **External services:** AI, music, media and voice features depend on provider availability, credentials, quotas and policies.
7. **Payment processing:** marketplace listings do not imply built-in escrow or payment processing.
8. **Official identity:** Digital ID is a FUNAAB ONE community identity card, not a university-issued ID.
9. **Production scale:** load testing, concurrency limits, monitoring and cost controls should be evaluated before a campus-wide high-traffic launch.
10. **Feature availability:** exact behavior can change as the codebase evolves; inspect the current implementation before assuming a feature is enabled in every deployment.

# 🧭 Future Product Roadmap

The following are **proposed ideas, not claims about current implementation**. They can be prioritized and developed in future releases.

## Social and identity
- Close Friends and private stories.
- Collaborative posts.
- Anonymous campus confessions with moderation.
- Voice posts.
- Campus polls and debates.
- Profile analytics.
- People-you-may-know recommendations.
- Profile portfolio and achievements showcase.

## Campus life
- Campus events, RSVP and attendance QR.
- Campus Radar for discovering active rooms, events and discussions.
- Lost & Found.
- Campus map and directory.
- Accommodation finder.
- Ride sharing / carpool coordination.
- Student services marketplace.
- Student opportunities hub for internships and scholarships.

## Academic productivity
- Student planner and timetable.
- Assignment and exam reminders.
- Course and department hubs.
- Study rooms.
- Peer tutoring bookings.
- AI flashcards and quiz generation.
- Document scanning and OCR.
- Career pathfinder and skill roadmaps.
- Voice-to-notes for permitted lecture recordings.

## Entertainment and community
- Listening parties.
- Campus gaming tournaments.
- Community channels.
- Watch parties for supported content.
- Campus magazine.
- Department-versus-department competitions.
- FUNAAB ONE Wrapped annual recap.

## Platform and infrastructure
- Offline-capable Progressive Web App.
- Expanded notification center.
- Enhanced moderation and safety center.
- More advanced admin analytics.
- Cross-device preference synchronization.
- Native push notifications.
- Additional call and room moderation tools.

# 🤝 Contributing

Contributions should preserve the existing platform architecture and avoid breaking established functionality.

Suggested workflow:

1. Review the existing implementation before editing.
2. Create a feature branch.
3. Keep changes focused and avoid unnecessary rewrites.
4. Preserve existing routes, database records, environment variables and integrations unless a change is explicitly required.
5. Add or update tests for changed behavior.
6. Run syntax checks and relevant tests.
7. Update documentation when behavior or configuration changes.
8. Submit a pull request describing the change and its testing status.

Never commit `.env`, API keys, API secrets, database passwords, private user data or production credentials.

# 🎯 Project Vision

FUNAAB ONE aims to become a connected digital campus for the Federal University of Agriculture, Abeokuta — a place where students can:

- Connect with fellow students.
- Share posts, stories and ideas.
- Communicate through private messages and voice calls.
- Host and join public audio discussions.
- Build communities.
- Discover and share academic resources.
- Buy and sell within the student community.
- Share a Digital ID.
- Personalize their digital campus experience.
- Discover music, play games and use AI-powered tools.

The long-term ambition is to grow FUNAAB ONE from a student social platform into a useful, trusted and engaging campus ecosystem.

---

## 👨‍💻 Developer

**Created by Rex**

Software Engineering  
Federal University of Agriculture, Abeokuta (FUNAAB)

**FUNAAB ONE — One Campus. One Community. One Platform.**
