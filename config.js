// Public configuration only. Both layouts read this file.
window.chatConfig = Object.freeze({
  mode: "demo", // "demo" | "api"
  apiBaseUrl: "/api/v1",
  locale: "uk-UA",
  timeoutMs: 60000,
  maxTextLength: 4000,
  maxVoiceSeconds: 60,
  maxVoiceBytes: 8388608
})
