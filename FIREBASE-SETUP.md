# Firebase setup

1. Create a Firebase project and register a Web App.
2. In Authentication, enable Email/Password.
3. Create a Cloud Firestore database. Use the included firestore.rules.
4. Open the Firebase AI Logic setup in the Firebase Console and choose the Gemini Developer API.
5. Add your web config under Nietzsche OS → Settings → Firebase + AI.
6. For AI production use, configure Firebase App Check as recommended by Firebase.
7. For Authentication, serve the app from a web origin (such as Netlify/GitHub Pages) and add that domain to Firebase Authorized domains.

The Firebase web config is not a secret credential; do not put service-account keys in the site.
