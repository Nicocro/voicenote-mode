const chatEl = document.getElementById("chat");
const chatListEl = document.getElementById("chat-list");
const recordBtn = document.getElementById("record-btn");
const statusEl = document.getElementById("status");
const newChatBtn = document.getElementById("new-chat-btn");

let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

let chats = {};
let currentChatId = null;

newChatBtn.addEventListener("click", createNewChat);

recordBtn.addEventListener("click", async () => {
    if (!isRecording) {
        await startRecording();
    } else {
        stopRecording();
    }
});

async function createNewChat() {
    try {
        const response = await fetch("/chats", { method: "POST" });
        const data = await response.json();
        const chatId = data.chat_id;

        chats[chatId] = { messages: [], title: "New Chat" };
        switchChat(chatId);
        renderChatList();
    } catch (err) {
        statusEl.textContent = "Error creating chat";
    }
}

function switchChat(chatId) {
    currentChatId = chatId;
    renderChatThread();
    renderChatList();
}

function renderChatList() {
    chatListEl.innerHTML = "";
    const chatIds = Object.keys(chats);

    for (const chatId of chatIds) {
        const chat = chats[chatId];
        const item = document.createElement("div");
        item.className = "chat-list-item" + (chatId === currentChatId ? " active" : "");
        item.textContent = chat.title;
        item.onclick = () => switchChat(chatId);
        chatListEl.appendChild(item);
    }
}

function renderChatThread() {
    chatEl.innerHTML = "";
    if (!currentChatId || !chats[currentChatId]) return;

    const messages = chats[currentChatId].messages;
    for (const msg of messages) {
        renderMessage(msg.role, msg.audioUrl, msg.tldr);
    }
}

function renderMessage(role, audioUrl, tldr) {
    const messageEl = document.createElement("div");
    messageEl.className = `message ${role}`;

    const label = role === "user" ? "You" : "AI";
    let html = `
        <div class="message-label">${label}</div>
        <audio controls src="${audioUrl}"></audio>
    `;

    if (tldr) {
        const id = "tldr-" + Date.now() + "-" + Math.random().toString(36).substr(2, 9);
        html += `
            <button class="tldr-toggle" onclick="toggleTldr('${id}')">Show TL;DR</button>
            <div id="${id}" class="tldr-content">${tldr}</div>
        `;
    }

    messageEl.innerHTML = html;
    chatEl.appendChild(messageEl);
    chatEl.scrollTop = chatEl.scrollHeight;
}

function generateChatTitle(messages) {
    if (messages.length === 0) return "New Chat";
    const firstUserMsg = messages.find(m => m.role === "user");
    if (firstUserMsg && firstUserMsg.tldr) {
        return firstUserMsg.tldr.substring(0, 30) + (firstUserMsg.tldr.length > 30 ? "..." : "");
    }
    return "Voice Chat";
}

async function startRecording() {
    if (!currentChatId) {
        await createNewChat();
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];

        mediaRecorder.ondataavailable = (e) => {
            audioChunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
            stream.getTracks().forEach((track) => track.stop());
            const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
            await sendAudio(audioBlob);
        };

        mediaRecorder.start();
        isRecording = true;
        recordBtn.textContent = "Stop";
        recordBtn.classList.add("recording");
        statusEl.textContent = "Recording...";
        statusEl.classList.add("recording");
    } catch (err) {
        statusEl.textContent = "Microphone access denied";
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
    }
    isRecording = false;
    recordBtn.textContent = "Record";
    recordBtn.classList.remove("recording");
    statusEl.textContent = "";
    statusEl.classList.remove("recording");
}

async function sendAudio(audioBlob) {
    const userAudioUrl = URL.createObjectURL(audioBlob);
    addMessage("user", userAudioUrl, null);

    recordBtn.disabled = true;
    statusEl.textContent = "Processing...";

    try {
        const formData = new FormData();
        formData.append("audio", audioBlob, "audio.webm");
        formData.append("chat_id", currentChatId);

        const response = await fetch("/chat", {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            throw new Error("Failed to get response");
        }

        const data = await response.json();
        const audioBytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0));
        const assistantBlob = new Blob([audioBytes], { type: "audio/mpeg" });
        const assistantAudioUrl = URL.createObjectURL(assistantBlob);

        addMessage("assistant", assistantAudioUrl, data.tldr);
    } catch (err) {
        statusEl.textContent = "Error: " + err.message;
    } finally {
        recordBtn.disabled = false;
        if (!statusEl.textContent.startsWith("Error")) {
            statusEl.textContent = "";
        }
    }
}

function addMessage(role, audioUrl, tldr) {
    if (!currentChatId || !chats[currentChatId]) return;

    chats[currentChatId].messages.push({ role, audioUrl, tldr });

    if (chats[currentChatId].messages.length === 2) {
        chats[currentChatId].title = generateChatTitle(chats[currentChatId].messages);
        renderChatList();
    }

    renderMessage(role, audioUrl, tldr);
}

function toggleTldr(id) {
    const el = document.getElementById(id);
    const btn = el.previousElementSibling;
    el.classList.toggle("visible");
    btn.textContent = el.classList.contains("visible") ? "Hide TL;DR" : "Show TL;DR";
}

createNewChat();
