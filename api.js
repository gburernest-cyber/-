function createChatApi(config, request = fetch) {
  const base = config.apiBaseUrl.replace(/\/$/, "")
  const nonempty = value => typeof value === "string" && value.trim().length > 0
  function validateChat(chat) {
    if (!nonempty(chat?.conversationId) || !nonempty(chat.title) ||
        !nonempty(chat.updatedAt) || !Number.isFinite(Date.parse(chat.updatedAt)) ||
        !Array.isArray(chat.messages) || chat.messages.some(message =>
          !nonempty(message?.messageId) || !["user", "assistant"].includes(message.role) ||
          !nonempty(message.text)) ||
        new Set(chat.messages.map(m => m.messageId)).size !== chat.messages.length) {
      throw new Error("INVALID_CONVERSATION")
    }
    return chat
  }
  async function invoke(path, options = {}) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), config.timeoutMs)
    try {
      const response = await request(base + path, {
        credentials: "same-origin", cache: "no-store", signal: controller.signal,
        ...options, headers: {Accept: "application/json", ...options.headers}
      })
      if (!response.ok) throw new Error("HTTP_" + response.status)
      return await response.json()
    } finally {
      clearTimeout(timeout)
    }
  }
  return {
    async listConversations() {
      const data = await invoke("/conversations")
      const chats = data?.conversations
      if (!Array.isArray(chats) || new Set(chats.map(c => c?.conversationId)).size !== chats.length)
        throw new Error("INVALID_HISTORY")
      return chats.map(validateChat)
    },
    async sendMessage({conversationId, clientMessageId, text, audio}) {
      if (!(conversationId === null || nonempty(conversationId)) || !nonempty(clientMessageId) ||
          (audio ? text !== undefined || !(audio instanceof Blob) || !audio.size ||
            audio.size > config.maxVoiceBytes || !audio.type.startsWith("audio/") :
            !nonempty(text) || text.length > config.maxTextLength)) throw new Error("INVALID_MESSAGE")
      const payload = {conversationId, clientMessageId, locale: config.locale,
        kind: audio ? "voice" : "text"}
      const options = {method: "POST"}
      if (audio) {
        options.body = new FormData()
        options.body.append("metadata", JSON.stringify(payload))
        options.body.append("audio", audio, "voice." + (audio.type.includes("mp4") ? "m4a" :
          audio.type.includes("ogg") ? "ogg" : "webm"))
      } else {
        options.headers = {"Content-Type": "application/json"}
        options.body = JSON.stringify({...payload, text})
      }
      const result = await invoke("/messages", options)
      const chat = validateChat(result?.conversation)
      if (result.clientMessageId !== clientMessageId ||
          (conversationId !== null && conversationId !== chat.conversationId) ||
          chat.messages.at(-1)?.role !== "assistant") throw new Error("INVALID_REPLY")
      return chat
    }
  }
}
