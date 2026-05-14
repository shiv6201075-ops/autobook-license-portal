const API = 'http://localhost:5000/api';
let token = localStorage.getItem('token');
let currentUser = null;

if (token) checkLogin();

async function checkLogin() {
  try {
    const res = await fetch(`${API}/dashboard/stats`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (res.ok) {
      currentUser = JSON.parse(localStorage.getItem('user'));
      showDashboard();
    } else {
      logout();
    }
  } catch (err) { logout(); }
}

async function login() {
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  
  const res = await fetch(`${API}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  
  if (data.token) {
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));
    showDashboard();
  } else {
    document.getElementById('loginError').textContent = data.error;
  }
}

function logout() {
  localStorage.clear();
  token = null;
  document.getElementById('loginPage').style.display = 'flex';
  document.getElementById('dashboard').style.display = 'none';
}

function showDashboard() {
  document.getElementById('loginPage').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  document.getElementById('userName').textContent = currentUser.name;
  document.getElementById('userRole').textContent = currentUser.role;
  
  document.getElementById('masterPanel').style.display = 'none';
  document.getElementById('superSellerPanel').style.display = 'none';
  document.getElementById('sellerPanel').style.display = 'none';
  
  if (currentUser.role === 'master') {
    document.getElementById('masterPanel').style.display = 'block';
    loadMasterStats();
    loadSuperSellers();
    loadTickets();
  } else if (currentUser.role === 'super_seller') {
    document.getElementById('superSellerPanel').style.display = 'block';
    loadSuperSellerStats();
    loadMySellers();
  } else if (currentUser.role === 'seller') {
    document.getElementById('sellerPanel').style.display = 'block';
    loadSellerStats();
    loadMyKeys();
  }
}

async function createSuperSeller() {
  const data = {
    name: document.getElementById('ssName').value,
    email: document.getElementById('ssEmail').value,
    password: document.getElementById('ssPassword').value
  };
  
  const res = await fetch(`${API}/master/super-seller`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(data)
  });
  const result = await res.json();
  if (result.success) {
    alert('Super seller created!');
    loadSuperSellers();
  } else alert(result.error);
}

async function createSeller() {
  const data = {
    name: document.getElementById('sellerName').value,
    email: document.getElementById('sellerEmail').value,
    password: document.getElementById('sellerPassword').value
  };
  
  const res = await fetch(`${API}/super-seller/seller`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(data)
  });
  const result = await res.json();
  if (result.success) {
    alert('Seller created!');
    loadMySellers();
  } else alert(result.error);
}

async function generateKeys() {
  const count = document.getElementById('keyCount').value;
  
  const res = await fetch(`${API}/seller/generate-keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ count: parseInt(count) })
  });
  const data = await res.json();
  if (data.success) {
    document.getElementById('generatedKeys').innerHTML = `<strong>Generated:</strong><br>${data.keys.join('<br>')}`;
    loadSellerStats();
    loadMyKeys();
  } else alert(data.error);
}

async function loadMasterStats() {
  const res = await fetch(`${API}/dashboard/stats`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const stats = await res.json();
  document.getElementById('masterStats').innerHTML = `
    <div class="stat-card"><h4>${stats.superSellersCount}</h4><p>Super Sellers</p></div>
    <div class="stat-card"><h4>${stats.sellersCount}</h4><p>Sellers</p></div>
    <div class="stat-card"><h4>${stats.totalLicenses}</h4><p>Total Keys</p></div>
    <div class="stat-card"><h4>${stats.usedLicenses}</h4><p>Used Keys</p></div>
    <div class="stat-card"><h4>${stats.ticketsCount}</h4><p>Tickets</p></div>
  `;
}

async function loadSuperSellers() {
  const res = await fetch(`${API}/master/super-sellers`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const sellers = await res.json();
  let html = '<table><tr><th>Name</th><th>Email</th></tr>';
  sellers.forEach(s => html += `<tr><td>${s.name}</td><td>${s.email}</td></tr>`);
  html += '</table>';
  document.getElementById('superSellersList').innerHTML = html;
}

async function loadTickets() {
  const res = await fetch(`${API}/tickets`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const tickets = await res.json();
  let html = '<table><tr><th>License</th><th>User</th><th>Ticket</th><th>Screenshot</th></tr>';
  tickets.forEach(t => {
    html += `<tr>
      <td>${t.licenseKey}</td>
      <td>${t.userName}<br><small>${t.userEmail}</small></td>
      <td>${t.ticketNumber}</td>
      <td>${t.screenshotPath ? '<a href="http://localhost:5000/'+t.screenshotPath+'" target="_blank">View</a>' : '-'}</td>
    </tr>`;
  });
  html += '</table>';
  document.getElementById('ticketsList').innerHTML = html;
}

async function loadSuperSellerStats() {
  const res = await fetch(`${API}/dashboard/stats`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const stats = await res.json();
  document.getElementById('superSellerStats').innerHTML = `
    <div class="stat-card"><h4>${stats.sellersCount}</h4><p>My Sellers</p></div>
    <div class="stat-card"><h4>${stats.totalLicenses}</h4><p>Total Keys</p></div>
    <div class="stat-card"><h4>${stats.usedLicenses}</h4><p>Used Keys</p></div>
  `;
}

async function loadMySellers() {
  const res = await fetch(`${API}/super-seller/my-sellers`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const sellers = await res.json();
  let html = '<table><tr><th>Name</th><th>Email</th><th>Shop</th></tr>';
  sellers.forEach(s => html += `<tr><td>${s.name}</td><td>${s.email}</td><td>${s.shopName || '-'}</td></tr>`);
  html += '</table>';
  document.getElementById('mySellersList').innerHTML = html;
}

async function loadSellerStats() {
  const res = await fetch(`${API}/dashboard/stats`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const stats = await res.json();
  document.getElementById('sellerStats').innerHTML = `
    <div class="stat-card"><h4>${stats.totalGenerated}</h4><p>Generated</p></div>
    <div class="stat-card"><h4>${stats.totalLicenses}</h4><p>Total Keys</p></div>
    <div class="stat-card"><h4>${stats.usedLicenses}</h4><p>Used</p></div>
    <div class="stat-card"><h4>${stats.remainingLicenses}</h4><p>Remaining</p></div>
  `;
}

async function loadMyKeys() {
  const res = await fetch(`${API}/seller/my-keys`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  const keys = await res.json();
  let html = '<table><tr><th>License Key</th><th>Status</th><th>Used By</th></tr>';
  keys.forEach(k => {
    html += `<tr>
      <td><code>${k.key}</code></td>
      <td>${k.isUsed ? 'Used' : 'Active'}</td>
      <td>${k.usedByEmail || '-'}</td>
    </tr>`;
  });
  html += '</table>';
  document.getElementById('myKeysList').innerHTML = html;
}