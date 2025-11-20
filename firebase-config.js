// Firebase Configuration for SlopBlock
// This config is loaded by the extension to connect to Firebase

const firebaseConfig = {
  apiKey: "AIzaSyBexUydtItKUMhz5kU8knz4odtLByQCSJ8",
  authDomain: "slopblock-d34bd.firebaseapp.com",
  databaseURL: "https://slopblock-d34bd-default-rtdb.firebaseio.com",
  projectId: "slopblock-d34bd",
  storageBucket: "slopblock-d34bd.firebasestorage.app",
  messagingSenderId: "90469594896",
  appId: "1:90469594896:web:fb5b0abdbe081626135795"
};

// Export for use in extension
// Note: Firebase SDK will be imported from CDN in firebase-service.js
if (typeof window !== 'undefined') {
  window.firebaseConfig = firebaseConfig;
}