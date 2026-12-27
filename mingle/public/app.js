const $ = s => document.querySelector(s);
const view = $('#view');
let token = localStorage.getItem('token');
let me;

// Escape user text before putting it in HTML (prevents XSS)
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const color = id => ['#4338e0', '#ff4f7b', '#0f9d8a', '#e8751a', '#9b3fd1'][id % 5];
const ago = t => new Date(t.replace(' ', 'T') + 'Z').toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const avatar = (id, name, cls = '') => `<a href="#user/${id}" class="avatar ${cls}" style="--c:${color(id)}">${esc(name[0])}</a>`;

function toast(msg) {
  $('#toast').textContent = msg;
  $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 2500);
}

async function api(url, method = 'GET', body) {
  const res = await fetch('/api' + url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body && JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && token) signOut();
    toast(data.error);
    throw new Error(data.error);
  }
  return data;
}

function signOut() {
  token = null;
  localStorage.removeItem('token');
  $('#app').hidden = true;
  $('#auth').hidden = false;
}

const followBtn = u => u.id === me.id ? '' :
  `<button data-follow="${u.id}" class="${u.isFollowing ? 'ghost' : ''}">${u.isFollowing ? 'Unfollow' : 'Follow'}</button>`;

const postCard = p => `
  <article class="card post" style="--c:${color(p.user_id)}">
    <div class="row">${avatar(p.user_id, p.username)}
      <div class="grow"><a href="#user/${p.user_id}"><b>@${esc(p.username)}</b></a><br><small>${ago(p.created)}</small></div>
      ${p.user_id === me.id ? `<button class="act" data-delete="${p.id}">Delete</button>` : ''}
    </div>
    <p class="text">${esc(p.body)}</p>
    <button class="act ${p.liked ? 'liked' : ''}" data-like="${p.id}">♥ ${p.likes}</button>
    <small>${p.comments.length} comments</small>
    ${p.comments.map(c => `<div class="comment"><a href="#user/${c.user_id}"><b>@${esc(c.username)}</b></a> ${esc(c.body)}</div>`).join('')}
    <form class="row" data-comment="${p.id}">
      <input class="grow" name="body" placeholder="Add a comment" maxlength="300" required>
      <button>Reply</button>
    </form>
  </article>`;

const composer = `<form class="card" id="composer">
  <textarea name="body" placeholder="What’s on your mind?" maxlength="500" required></textarea>
  <button>Post</button></form>`;

async function render() {
  const [page, id] = (location.hash.slice(1) || 'home').split('/');
  me = await api('/me');
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + page));

  if (page === 'people') {
    const users = await api('/users');
    view.innerHTML = users.map(u => `<div class="card row">${avatar(u.id, u.username)}
      <div class="grow"><a href="#user/${u.id}"><b>@${esc(u.username)}</b></a><br><small>${u.followers} followers</small></div>
      ${followBtn(u)}</div>`).join('') || '<p class="card">No one else yet. Invite a friend to sign up.</p>';
  } else if (page === 'me' || page === 'user') {
    const u = page === 'me' ? me : await api('/users/' + id);
    const posts = await api('/posts?user=' + u.id);
    view.innerHTML = `<section class="card">
      <div class="row">${avatar(u.id, u.username, 'big')}<h2 class="grow">@${esc(u.username)}</h2>${followBtn(u)}</div>
      <div class="stats"><span><b>${u.posts}</b> posts</span><span><b>${u.followers}</b> followers</span><span><b>${u.following}</b> following</span></div>
      ${u.id === me.id
        ? `<form class="row" id="bio"><input class="grow" name="bio" maxlength="160" value="${esc(u.bio)}" placeholder="Write a short bio"><button>Save</button></form>`
        : `<p class="text">${esc(u.bio)}</p>`}
    </section>` + posts.map(postCard).join('');
  } else {
    const posts = await api('/posts' + (page === 'following' ? '?feed=following' : ''));
    const following = page === 'following';
    const top = following ? '<h2>Posts from people you follow</h2>' : composer;
    const empty = following
      ? 'Nothing here yet. Follow someone from the People page.'
      : 'No posts yet. Write the first one.';
    view.innerHTML = top + (posts.map(postCard).join('') || `<p class="card">${empty}</p>`);
  }
}

async function start() {
  $('#auth').hidden = true;
  $('#app').hidden = false;
  await render();
}

$('#authForm').onsubmit = async e => {
  e.preventDefault();
  const action = e.submitter?.value || 'login';
  const data = await api('/' + action, 'POST', Object.fromEntries(new FormData(e.target)));
  token = data.token;
  localStorage.setItem('token', token);
  e.target.reset();
  location.hash = 'home';
  start();
};

view.onsubmit = async e => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  if (f.id === 'composer') await api('/posts', 'POST', data);
  else if (f.id === 'bio') { await api('/me', 'PUT', data); toast('Saved'); }
  else await api(`/posts/${f.dataset.comment}/comments`, 'POST', data);
  render();
};

view.onclick = async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { like, follow, delete: del } = b.dataset;
  if (like) await api(`/posts/${like}/like`, 'POST');
  else if (follow) await api(`/users/${follow}/follow`, 'POST');
  else if (del && confirm('Delete this post?')) await api('/posts/' + del, 'DELETE');
  else return;
  render();
};

$('#logout').onclick = async () => { await api('/logout', 'POST'); signOut(); };
window.onhashchange = () => token && render();
token ? start() : signOut();