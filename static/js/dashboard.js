// 仪表盘页面JavaScript

document.addEventListener('DOMContentLoaded', function() {
    // 初始化所有功能
    initTaskManagement();
    initModalHandlers();
    initSupervision();
    initComments();
    loadCommentsForTasks();
});

// 任务管理
function initTaskManagement() {
    // 添加任务表单
    const addTaskForm = document.getElementById('add-task-form');
    if (addTaskForm) {
        addTaskForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const titleInput = document.getElementById('task-title');
            const descInput = document.getElementById('task-desc');
            
            const title = titleInput.value.trim();
            const description = descInput.value.trim();
            
            if (!title) return;
            
            try {
                const response = await fetch('/api/tasks', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ title, description })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    // 清空表单
                    titleInput.value = '';
                    descInput.value = '';
                    
                    // 刷新页面显示新任务
                    window.location.reload();
                } else {
                    utils.showNotification(data.error || '添加任务失败', 'error');
                }
            } catch (error) {
                console.error('Error:', error);
                utils.showNotification('添加任务失败', 'error');
            }
        });
    }
    
    // 任务完成复选框
    document.querySelectorAll('.task-checkbox').forEach(checkbox => {
        checkbox.addEventListener('change', async function() {
            const taskId = this.dataset.taskId;
            const isChecked = this.checked;
            
            if (!isChecked) return; // 不允许取消完成
            
            try {
                const response = await fetch(`/api/tasks/${taskId}/complete`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
                
                const data = await response.json();
                
                if (data.success) {
                    // 更新UI
                    const taskCard = this.closest('.task-card');
                    taskCard.classList.add('completed');
                    utils.showNotification('任务已完成！', 'success');
                } else {
                    utils.showNotification(data.error || '操作失败', 'error');
                    this.checked = false;
                }
            } catch (error) {
                console.error('Error:', error);
                utils.showNotification('操作失败', 'error');
                this.checked = false;
            }
        });
    });
    
    // 上传凭证按钮
    document.querySelectorAll('.upload-proof-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const taskId = this.dataset.taskId;
            document.getElementById('upload-task-id').value = taskId;
            openModal('upload-modal');
        });
    });
}

// 模态框处理
function initModalHandlers() {
    // 关闭按钮
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', function() {
            const modal = this.closest('.modal');
            closeModal(modal.id);
        });
    });
    
    // 点击背景关闭
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', function(e) {
            if (e.target === this) {
                closeModal(this.id);
            }
        });
    });
    
    // 文件预览
    const proofImageInput = document.getElementById('proof-image');
    if (proofImageInput) {
        proofImageInput.addEventListener('change', function() {
            const file = this.files[0];
            const preview = document.getElementById('file-preview');
            
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    preview.innerHTML = `<img src="${e.target.result}" alt="预览">`;
                    preview.classList.add('has-image');
                };
                reader.readAsDataURL(file);
            } else {
                preview.innerHTML = '';
                preview.classList.remove('has-image');
            }
        });
    }
    
    // 上传表单提交
    const uploadForm = document.getElementById('upload-form');
    if (uploadForm) {
        uploadForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const formData = new FormData(this);
            const taskId = document.getElementById('upload-task-id').value;
            
            try {
                const response = await fetch(`/api/tasks/${taskId}/proof`, {
                    method: 'POST',
                    body: formData
                });
                
                const data = await response.json();
                
                if (data.success) {
                    utils.showNotification('凭证上传成功！', 'success');
                    closeModal('upload-modal');
                    // 刷新页面显示新凭证
                    setTimeout(() => window.location.reload(), 500);
                } else {
                    utils.showNotification(data.error || '上传失败', 'error');
                }
            } catch (error) {
                console.error('Error:', error);
                utils.showNotification('上传失败', 'error');
            }
        });
    }
}

// 监督功能
function initSupervision() {
    // 添加监督按钮
    const addSupervisionBtn = document.getElementById('add-supervision-btn');
    if (addSupervisionBtn) {
        addSupervisionBtn.addEventListener('click', function() {
            openModal('supervision-modal');
        });
    }
    
    // 用户搜索
    const usernameInput = document.getElementById('supervision-username');
    const searchResults = document.getElementById('user-search-results');
    
    if (usernameInput) {
        usernameInput.addEventListener('input', utils.debounce(async function() {
            const query = this.value.trim();
            
            if (query.length < 2) {
                searchResults.innerHTML = '';
                return;
            }
            
            try {
                const response = await fetch(`/api/users/search?q=${encodeURIComponent(query)}`);
                const users = await response.json();
                
                searchResults.innerHTML = users.map(user => `
                    <div class="search-result-item" data-username="${user.username}">
                        ${user.username}
                    </div>
                `).join('');
                
                // 点击选择用户
                searchResults.querySelectorAll('.search-result-item').forEach(item => {
                    item.addEventListener('click', function() {
                        usernameInput.value = this.dataset.username;
                        searchResults.innerHTML = '';
                    });
                });
            } catch (error) {
                console.error('Error:', error);
            }
        }, 300));
    }
    
    // 监督表单提交
    const supervisionForm = document.getElementById('supervision-form');
    if (supervisionForm) {
        supervisionForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const username = document.getElementById('supervision-username').value.trim();
            
            if (!username) return;
            
            try {
                const response = await fetch('/api/supervisions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ username })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    utils.showNotification('监督关系已建立！', 'success');
                    closeModal('supervision-modal');
                    setTimeout(() => window.location.reload(), 500);
                } else {
                    utils.showNotification(data.error || '操作失败', 'error');
                }
            } catch (error) {
                console.error('Error:', error);
                utils.showNotification('操作失败', 'error');
            }
        });
    }
}

// 评论功能
function initComments() {
    // 评论按钮
    document.querySelectorAll('.comment-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const taskId = this.dataset.taskId;
            document.getElementById('comment-task-id').value = taskId;
            loadExistingComments(taskId);
            openModal('comment-modal');
        });
    });
    
    // 评论表单提交
    const commentForm = document.getElementById('comment-form');
    if (commentForm) {
        commentForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const taskId = document.getElementById('comment-task-id').value;
            const content = document.getElementById('comment-content').value.trim();
            
            if (!content) return;
            
            try {
                const response = await fetch(`/api/tasks/${taskId}/comments`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ content })
                });
                
                const data = await response.json();
                
                if (data.success) {
                    utils.showNotification('评论已发布！', 'success');
                    document.getElementById('comment-content').value = '';
                    loadExistingComments(taskId);
                } else {
                    utils.showNotification(data.error || '评论失败', 'error');
                }
            } catch (error) {
                console.error('Error:', error);
                utils.showNotification('评论失败', 'error');
            }
        });
    }
}

// 加载现有评论
async function loadExistingComments(taskId) {
    const container = document.getElementById('existing-comments');
    
    try {
        const response = await fetch(`/api/tasks/${taskId}/comments`);
        const comments = await response.json();
        
        if (comments.length === 0) {
            container.innerHTML = '<p class="empty-text">暂无评论</p>';
            return;
        }
        
        container.innerHTML = comments.map(comment => `
            <div class="comment-item">
                <div class="user-avatar small">${comment.username[0]}</div>
                <div class="comment-content">
                    <div class="comment-author">${comment.username}</div>
                    <div class="comment-text">${escapeHtml(comment.content)}</div>
                    <div class="comment-time">${utils.formatDate(comment.created_at)}</div>
                </div>
            </div>
        `).join('');
    } catch (error) {
        console.error('Error:', error);
        container.innerHTML = '<p class="empty-text">加载评论失败</p>';
    }
}

// 为所有任务加载评论
async function loadCommentsForTasks() {
    const taskCards = document.querySelectorAll('.task-card[data-task-id]');
    
    taskCards.forEach(async card => {
        const taskId = card.dataset.taskId;
        const commentsContainer = card.querySelector('.comments-list');
        
        if (!commentsContainer) return;
        
        try {
            const response = await fetch(`/api/tasks/${taskId}/comments`);
            const comments = await response.json();
            
            if (comments.length > 0) {
                // 只显示最新的2条评论
                const recentComments = comments.slice(0, 2);
                commentsContainer.innerHTML = recentComments.map(comment => `
                    <div class="comment-item">
                        <div class="user-avatar small">${comment.username[0]}</div>
                        <div class="comment-content">
                            <div class="comment-author">${comment.username}</div>
                            <div class="comment-text">${escapeHtml(comment.content)}</div>
                        </div>
                    </div>
                `).join('');
                
                if (comments.length > 2) {
                    commentsContainer.innerHTML += `
                        <div class="more-comments">
                            <button class="btn btn-small btn-secondary" onclick="viewAllComments(${taskId})">
                                查看全部 ${comments.length} 条评论
                            </button>
                        </div>
                    `;
                }
            }
        } catch (error) {
            console.error('Error loading comments:', error);
        }
    });
}

// 查看所有评论
function viewAllComments(taskId) {
    document.getElementById('comment-task-id').value = taskId;
    loadExistingComments(taskId);
    openModal('comment-modal');
}

// 查看凭证大图
function viewProofImage(src) {
    const modal = document.getElementById('proof-view-modal');
    const img = document.getElementById('proof-view-image');
    img.src = src;
    openModal('proof-view-modal');
}

// 初始化查看凭证按钮
document.addEventListener('DOMContentLoaded', function() {
    // 查看凭证按钮
    document.querySelectorAll('.view-proof-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const taskCard = this.closest('.task-card');
            const proofImages = taskCard.querySelectorAll('.proof-image');
            
            if (proofImages.length > 0) {
                // 显示第一张凭证大图
                viewProofImage(proofImages[0].src);
            } else {
                utils.showNotification('暂无凭证图片', 'info');
            }
        });
    });
});

// 模态框控制
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
        
        // 重置表单
        const form = modal.querySelector('form');
        if (form) {
            form.reset();
        }
        
        // 清除文件预览
        const preview = modal.querySelector('.file-preview');
        if (preview) {
            preview.innerHTML = '';
            preview.classList.remove('has-image');
        }
        
        // 清除搜索结果
        const searchResults = modal.querySelector('.search-results');
        if (searchResults) {
            searchResults.innerHTML = '';
        }
    }
}

// HTML转义
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 键盘快捷键
document.addEventListener('keydown', function(e) {
    // ESC关闭模态框
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.active').forEach(modal => {
            closeModal(modal.id);
        });
    }
});
