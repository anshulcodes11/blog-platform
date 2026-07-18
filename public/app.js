let token = localStorage.getItem('token');
let currentUser = localStorage.getItem('username');

window.onload = () => {
  if (token) showDashboard();
};

async function register() {
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  const res = await fetch('/api/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  document.getElementById('auth-msg').textContent = data.message || data.error;
}

async function login() {
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  const res = await fetch('/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  if (data.token) {
    token = data.token;
    currentUser = data.username;
    localStorage.setItem('token', token);
    localStorage.setItem('username', currentUser);
    showDashboard();
  } else {
    document.getElementById('auth-msg').textContent = data.error;
  }
}

function logout() {
  localStorage.clear();
  token = null;
  currentUser = null;
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('auth-section').style.display = 'block';
}

function showDashboard() {
  document.getElementById('auth-section').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  document.getElementById('welcome-msg').textContent = `👋 Hello, ${currentUser}`;
  loadPosts();
}

async function createPost() {
  const title = document.getElementById('post-title').value;
  const content = document.getElementById('post-content').value;
  await fetch('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'authorization': token },
    body: JSON.stringify({ title, content })
  });
  document.getElementById('post-title').value = '';
  document.getElementById('post-content').value = '';
  loadPosts();
}

async function loadPosts() {
  const res = await fetch('/api/posts');
  const posts = await res.json();
  const container = document.getElementById('posts-container');
  container.innerHTML = '';
  posts.forEach(post => {
    const div = document.createElement('div');
    div.className = 'post';
    div.innerHTML = `
      <h3>${post.title}</h3>
      <div class="meta">By ${post.username} • ${new Date(post.created_at).toLocaleDateString()}</div>
      <p>${post.content}</p>
      ${post.username === currentUser ? `<button class="danger" onclick="deletePost(${post.id})">Delete</button>` : ''}
      <div class="comments" id="comments-${post.id}"></div>
      <div class="comment-form">
        <input type="text" id="c-${post.id}" placeholder="Add a comment..." />
        <button onclick="addComment(${post.id})">Comment</button>
      </div>`;
    container.appendChild(div);
    loadComments(post.id);
  });
}

async function deletePost(id) {
  await fetch(`/api/posts/${id}`, {
    method: 'DELETE',
    headers: { 'authorization': token }
  });
  loadPosts();
}

async function loadComments(postId) {
  const res = await fetch(`/api/posts/${postId}/comments`);
  const comments = await res.json();
  const div = document.getElementById(`comments-${postId}`);
  div.innerHTML = comments.map(c =>
    `<div class="comment"><strong>${c.username}:</strong> ${c.content}</div>`
  ).join('');
}

async function addComment(postId) {
  const input = document.getElementById(`c-${postId}`);
  await fetch(`/api/posts/${postId}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'authorization': token },
    body: JSON.stringify({ content: input.value })
  });
  input.value = '';
  loadComments(postId);
}