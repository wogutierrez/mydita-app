import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// Replace these placeholder strings with the config from your Firebase Console
const firebaseConfig = {
  apiKey: "AIzaSyDO0W5Fl13ofCvW67WFBWVPQDxbP5gVEV0",
  authDomain: "mydita-pos.firebaseapp.com",
  projectId: "mydita-pos",
  storageBucket: "mydita-pos.firebasestorage.app",
  messagingSenderId: "376165689013",
  appId: "1:376165689013:web:22fdecf2d597aa562fc0fc",
};

// Initialize Firebase and export the Firestore database instance
const app = initializeApp(firebaseConfig);
export const remoteDb = getFirestore(app);
export const auth = getAuth(app);
