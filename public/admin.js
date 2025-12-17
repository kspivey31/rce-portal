document.addEventListener('DOMContentLoaded', () => {
  const usersTableBody = document.querySelector('#users-table tbody');
  const refreshBtn = document.getElementById('refresh-users');
  let currentResetUserId = null;

  function fetchUsers() {
    fetch('/api/admin/users', { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        usersTableBody.innerHTML = '';
        (data.users || []).forEach(user => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${user.id}</td>
            <td>${user.username}</td>
            <td>${user.role}</td>
            <td>${user.email || ''}</td>
            <td>${user.full_name || ''}</td>
            <td>${user.is_active ? 'Active' : 'Disabled'}</td>
            <td>
              <button class="reset-btn" data-id="${user.id}">Reset Password</button>
              <button class="toggle-btn" data-id="${user.id}" data-active="${user.is_active}">
                ${user.is_active ? 'Disable' : 'Enable'}
              </button>
            </td>
          `;
          usersTableBody.appendChild(tr);
        });
      });
  }

  refreshBtn.addEventListener('click', fetchUsers);
  fetchUsers();

  // Modal logic
  const modal = document.getElementById('reset-modal');
  const closeModal = document.getElementById('close-reset-modal');
  const submitReset = document.getElementById('submit-reset');
  const newPasswordInput = document.getElementById('new-password');

  usersTableBody.addEventListener('click', (e) => {
    if (e.target.classList.contains('reset-btn')) {
      currentResetUserId = e.target.dataset.id;
      modal.style.display = 'block';
      newPasswordInput.value = '';
    } else if (e.target.classList.contains('toggle-btn')) {
      const userId = e.target.dataset.id;
      const isActive = e.target.dataset.active === 'true';
      fetch(`/api/admin/users/${userId}/active`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ isActive: !isActive })
      })
        .then(res => res.json())
        .then(() => fetchUsers());
    }
  });

  closeModal.onclick = () => { modal.style.display = 'none'; };
  window.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

  submitReset.onclick = () => {
    const newPassword = newPasswordInput.value;
    if (!newPassword || newPassword.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }
    fetch(`/api/admin/users/${currentResetUserId}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ newPassword })
    })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          alert('Password reset successful.');
          modal.style.display = 'none';
        } else {
          alert(data.error || 'Reset failed.');
        }
      });
  };
});
