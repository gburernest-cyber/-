
const $=id=>document.getElementById(id)
const paths={x:'M6 6l12 12M6 18 18 6',plus:'M12 4v16M4 12h16',panel:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M9 3v18',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.01',chat:'M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11.5Z',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4',send:'M21 3 3 10l8 3 3 8Z M11 13 21 3',file:'M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6m-6 4h4',home:'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',work:'M3 7h18v13H3ZM9 7V4h6v3M3 12q9 4 18 0M12 13v2',health:'M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z M6 12h3l2-3 2 6 2-3h3'}
const icon=(i,w=21)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
const topics=[
['file','#2165dc','#e8f1ff','Як отримати статус S?','Оформлення статусу S','Ви вже у Швейцарії чи тільки плануєте приїзд?'],
['home','#198768','#def6ed','Як знайти житло?','Пошук житла в Цюриху','Вам потрібне тимчасове житло чи квартира для тривалої оренди?'],
['work','#8955cb','#f1eaff','Як знайти роботу?','Робота у Швейцарії','Яку роботу ви шукаєте та якими мовами володієте?'],
['health','#ce7222','#fff0db','Як оформити страхування?','Медичне страхування','У якому кантоні ви живете? Це допоможе уточнити відповідь.'],
[,,, 'Де вивчати німецьку мову?', 'Курси німецької мови','Вам зручніше вчитися онлайн чи відвідувати заняття у вашому місті?'],
[,,, 'Як записати дитину до школи?', 'Запис дитини до школи','Скільки років дитині та в якому місті ви живете?']]


const config = window.chatConfig
const demo = config.mode === 'demo'
if (!demo && config.mode !== 'api') throw new Error('Unknown chat mode')
const api = createChatApi(config)
const input = $('question')
const drafts = new Map()
let chats = [], currentId = null, recording = null, busy = false, pending = null
const chatKey = () => currentId ?? ''
const isDrawer = () => !!$('fresh') || matchMedia('(max-width:780px)').matches
input.maxLength = config.maxTextLength

function status(message = '', retry) {
  $('status').textContent = message
  if (retry) {
    const button = document.createElement('button')
    button.textContent = 'Повторити'
    button.onclick = retry
    $('status').append(' ', button)
  }
}
function lock(value) {
  busy = value
  input.readOnly = value
  for (const button of document.querySelectorAll('#add,#fresh,#cards button,nav button,#mic,#send'))
    button.disabled = value
}
function resize() {
  input.style.height = 'auto'
  input.style.height = Math.min(140, input.scrollHeight) + 'px'
}
function drawer(open) {
  document.body.classList.toggle('open', open)
  document.querySelector('main').inert = open
  $('menu').setAttribute('aria-expanded', String(open))
  if (open) $('close').focus()
}
function dateLabel(value) {
  const date = new Date(value)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Сьогодні'
  if (date.toDateString() === yesterday.toDateString()) return 'Учора'
  return date.toLocaleDateString(config.locale)
}
function show(chat) {
  cancelVoice()
  drawer(false)
  status()
  currentId = chat?.conversationId ?? null
  pending = null
  input.value = drafts.get(chatKey()) || ''
  resize()
  $('welcome').hidden = !!chat
  $('messages').hidden = !chat
  $('messages').replaceChildren()
  $('historyList').replaceChildren()
  let day
  chats.sort((a,b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  for (const item of chats) {
    const date = dateLabel(item.updatedAt)
    if (date !== day) {
      const label = document.createElement('small')
      label.textContent = day = date
      $('historyList').append(label)
    }
    const button = document.createElement('button')
    button.innerHTML = icon('chat',18) + '<span></span>'
    button.lastChild.textContent = item.title
    button.onclick = () => show(item)
    if (item.conversationId === currentId) button.className = 'active'
    $('historyList').append(button)
  }
  for (const message of chat?.messages || []) {
    const bubble = document.createElement('div')
    const assistant = message.role === 'assistant'
    bubble.className = assistant ? 'bubble bot' : 'bubble me'
    if (assistant) bubble.innerHTML = '<b>Перші кроки</b>'
    bubble.append(message.text)
    $('messages').append(bubble)
  }
  $('view').scrollTop = chat ? $('view').scrollHeight : 0
}
function sampleChat(id, title, question, answer, previous = []) {
  return {conversationId:id, title, updatedAt:new Date().toISOString(), messages:[
    ...previous,
    {messageId:String(previous.length),role:'user',text:question},
    {messageId:String(previous.length+1),role:'assistant',text:answer}
  ]}
}
function sampleReply(message) {
  const chat = chats.find(c => c.conversationId === currentId)
  const question = message.text || 'Голосове повідомлення (демо)'
  const answer = topics.find(t => t[3] === question)?.[5] ||
    'Це приклад відповіді. У демоверсії запитання не надсилаються на сервер.'
  return sampleChat(currentId ?? message.clientMessageId, chat?.title || question, question, answer, chat?.messages)
}
async function loadHistory() {
  lock(true)
  status('Завантаження чатів…')
  try {
    if (demo) {
      chats = topics.map((t,i) => {
        const chat = sampleChat('example-'+i,t[4],t[3],t[5])
        const date = new Date()
        date.setDate(date.getDate() - Math.floor(i/2))
        chat.updatedAt = date.toISOString()
        return chat
      })
    } else chats = await api.listConversations()
    show(null)
    lock(false)
  } catch {
    status('Не вдалося завантажити історію.',loadHistory)
  }
}

function cancelVoice() {
  const active = recording
  recording = null
  if (active) {
    clearInterval(active.clock)
    if (active.recorder?.state === 'recording') active.recorder.stop()
    active.stream?.getTracks().forEach(track => track.stop())
  }
  $('voice').hidden = true
  input.hidden = false
  $('mic').innerHTML = icon('mic')
  $('mic').setAttribute('aria-label', demo ? 'Голосове повідомлення (демо)' : 'Записати голосове повідомлення')
}
async function startVoice() {
  if (recording) { cancelVoice(); status(); return }
  status()
  pending = null
  const active = {chunks:[]}
  recording = active
  lock(true)
  try {
    if (!demo) {
      if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) throw new Error()
      const stream = await navigator.mediaDevices.getUserMedia({audio:true})
      if (recording !== active) { stream.getTracks().forEach(t => t.stop()); return }
      active.stream = stream
      const mimeType = ['audio/webm','audio/mp4','audio/ogg'].find(t => MediaRecorder.isTypeSupported(t))
      if (!mimeType) throw new Error()
      const recorder = active.recorder = new MediaRecorder(stream,{mimeType})
      recorder.ondataavailable = event => active.chunks.push(event.data)
      recorder.onerror = () => {
        if (recording === active) { cancelVoice(); status('Помилка запису. Спробуйте ще раз.') }
      }
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop())
        if (recording !== active) return
        clearInterval(active.clock)
        const audio = new Blob(active.chunks,{type:recorder.mimeType})
        if (!audio.size || audio.size > config.maxVoiceBytes) {
          cancelVoice()
          status('Запис порожній або завеликий. Спробуйте ще раз.')
          return
        }
        active.audio = audio
        if (active.submit) submit()
        else $('voice').textContent = 'Запис готовий'
      }
      recorder.start()
    }
    input.hidden = true
    $('voice').hidden = false
    $('mic').innerHTML = icon('x')
    $('mic').setAttribute('aria-label','Скасувати запис')
    const start = Date.now()
    function tick() {
      const seconds = Math.floor((Date.now()-start)/1000)
      $('voice').textContent = (demo ? '● Демо ' : '● ') + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0')
      if (seconds >= config.maxVoiceSeconds) {
        clearInterval(active.clock)
        if (active.recorder?.state === 'recording') active.recorder.stop()
        else if (demo) cancelVoice()
      }
    }
    tick()
    active.clock = setInterval(tick,250)
  } catch {
    cancelVoice()
    status('Мікрофон недоступний. Перевірте дозвіл або напишіть запитання.')
  } finally { lock(false) }
}
function makeMessage(content) {
  return {conversationId:currentId, clientMessageId:demo ? 'demo-'+Date.now() : crypto.randomUUID(), ...content}
}
async function submit(retryVoice = false) {
  if (busy) return
  if (pending?.audio && retryVoice !== true) {
    status('Повторити надсилання запису?', () => submit(true))
    return
  }
  if (recording) {
    if (!demo && !recording.audio) {
      recording.submit = true
      if (recording.recorder.state === 'recording') recording.recorder.stop()
      return
    }
    pending = makeMessage(demo ? {} : {audio:recording.audio})
    cancelVoice()
  }
  if (!pending && !input.value.trim()) { input.focus(); return }
  lock(true)
  status('Очікуємо на відповідь…')
  try {
    pending ??= makeMessage({text:input.value.trim()})
    const chat = demo ? sampleReply(pending) : await api.sendMessage(pending)
    chats = [chat,...chats.filter(c => c.conversationId !== chat.conversationId)]
    if (pending.audio) drafts.set(chat.conversationId,input.value)
    if (!pending.audio || currentId === null) drafts.set(chatKey(),'')
    show(chat)
  } catch {
    status(pending?.audio ? 'Запис не підтверджено. Повторити надсилання?' : 'Відповідь не отримано.', () => submit(true))
  } finally { lock(false) }
}
for (const [name,color,background,question] of topics.slice(0,4)) {
  const button = document.createElement('button')
  button.innerHTML = '<span class="icon" style="background:'+background+';color:'+color+'">'+icon(name,23)+'</span>'
  button.append(question)
  button.onclick = () => {
    cancelVoice()
    pending = null
    input.value = question
    drafts.set(chatKey(),question)
    submit()
  }
  $('cards').append(button)
}
if (!demo) {
  document.querySelector('.bottom small').textContent = 'ШІ може помилятися. Перевіряйте важливу інформацію.'
  $('info').querySelector('p').textContent = 'Запитання та надіслані голосові записи обробляє сервер. Не вказуйте конфіденційні дані.'
}
input.oninput = () => { pending = null; status(); resize(); drafts.set(chatKey(),input.value) }
input.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit() }
}
$('send').onclick = submit
$('mic').onclick = startVoice
$('add').onclick = () => { show(null); input.focus() }
if ($('fresh')) $('fresh').onclick = () => show(null)
$('menu').onclick = () => isDrawer() ? drawer(true) : document.body.classList.toggle('fold')
$('shade').onclick = $('close').onclick = () => drawer(false)
$('help').onclick = () => $('info').showModal()
document.addEventListener('keydown',event => { if (event.key === 'Escape') drawer(false) })
window.addEventListener('pagehide',cancelVoice)
loadHistory()
