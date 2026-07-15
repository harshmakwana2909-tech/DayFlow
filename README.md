# Dayflow HRMS

Dayflow is a responsive MERN human-resources system for employees and a single Management role.

## Included

- JWT authentication, secure public employee registration, and a protected Management seed account
- Real Resend email-verification flow (production sender-domain steps documented below)
- Employee profile, contact details, avatar upload, and Cloudinary document-ready storage
- Check-in / check-out attendance and Management status correction
- Employee leave requests and Management approve/reject workflow with comments
- Management employee directory, job details, and editable monthly salary structure
- Employee read-only compensation view

## Run locally

1. Copy `server/.env.example` to `server/.env` and fill the values.
2. Create a free MongoDB Atlas database and put its connection URI in `MONGODB_URI`.
3. Create a free Cloudinary account and add its three credentials. Image/document uploads need these values.
4. Create a Resend API key. For local testing, use Resend's permitted onboarding/testing sender and recipient. Set `EMAIL_FROM` accordingly.
5. Create the first Management account:

```bash
npm run seed:manager
```

6. Start both apps:

```bash
npm run dev
```

Open `http://localhost:5173`.

## Free-tier deployment plan

- **MongoDB Atlas M0:** database
- **Cloudinary Free:** avatars and employee documents
- **Resend Free:** verification email
- **Render Free:** deploy `server`; set build command `npm install`, start command `npm start`, and all values from `server/.env`
- **Netlify Free:** deploy `client`; build command `npm run build`, publish directory `dist`, and set `VITE_API_URL` to `https://your-render-service.onrender.com/api`

Update Render's `CLIENT_URL` to the final Netlify site URL (or a comma-separated list while developing).

## Resend production sender domain

Before real users can receive verification emails, buy or use a domain you control, such as `yourcompany.com`. In Resend, add that domain and copy the DNS records it provides (usually SPF/DKIM) into the domain provider's DNS settings. Once Resend shows the domain as verified, set:

```env
EMAIL_FROM=Dayflow <verify@yourcompany.com>
```

No domain is needed to start local development. Do not commit `server/.env` or any service secret.
