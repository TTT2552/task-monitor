from flask import Flask, render_template, request, jsonify, redirect, url_for, flash
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, logout_user, login_required, current_user
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from datetime import datetime, date
from datetime import datetime as dt
import os
import uuid

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'your-secret-key-here')

# 数据库配置：优先使用 PostgreSQL，否则使用 SQLite
database_url = os.environ.get('DATABASE_URL')
if database_url:
    # Render 使用 PostgreSQL
    app.config['SQLALCHEMY_DATABASE_URI'] = database_url.replace('postgres://', 'postgresql://')
else:
    # 本地开发使用 SQLite
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///task_tracker.db'

app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = 'static/uploads'
app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024  # 16MB max file size

# 确保上传文件夹存在
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

db = SQLAlchemy(app)
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'login'

# 数据库模型
class User(UserMixin, db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(120), nullable=False)
    avatar = db.Column(db.String(200), default='default_avatar.png')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # 关系
    tasks = db.relationship('Task', backref='owner', lazy=True)
    supervisions_given = db.relationship('Supervision', foreign_keys='Supervision.supervisor_id', backref='supervisor', lazy=True)
    supervisions_received = db.relationship('Supervision', foreign_keys='Supervision.supervised_id', backref='supervised', lazy=True)

class Task(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    due_date = db.Column(db.Date, default=date.today)
    is_completed = db.Column(db.Boolean, default=False)
    completed_at = db.Column(db.DateTime)
    
    # 关系
    proofs = db.relationship('TaskProof', backref='task', lazy=True, cascade='all, delete-orphan')
    comments = db.relationship('Comment', backref='task', lazy=True, cascade='all, delete-orphan')

class TaskProof(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey('task.id'), nullable=False)
    image_path = db.Column(db.String(300), nullable=False)
    uploaded_at = db.Column(db.DateTime, default=datetime.utcnow)
    description = db.Column(db.Text)

class Supervision(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    supervisor_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    supervised_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    status = db.Column(db.String(20), default='active')  # active, pending, ended

class Comment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey('task.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    user = db.relationship('User', backref='comments')

@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))

# 路由
@app.route('/')
def index():
    if current_user.is_authenticated:
        return redirect(url_for('dashboard'))
    return render_template('index.html')

@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form.get('username')
        email = request.form.get('email')
        password = request.form.get('password')
        
        if User.query.filter_by(username=username).first():
            flash('用户名已存在')
            return redirect(url_for('register'))
        
        if User.query.filter_by(email=email).first():
            flash('邮箱已注册')
            return redirect(url_for('register'))
        
        user = User(
            username=username,
            email=email,
            password_hash=generate_password_hash(password)
        )
        db.session.add(user)
        db.session.commit()
        
        flash('注册成功，请登录')
        return redirect(url_for('login'))
    
    return render_template('register.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        
        user = User.query.filter_by(username=username).first()
        
        if user and check_password_hash(user.password_hash, password):
            login_user(user)
            return redirect(url_for('dashboard'))
        
        flash('用户名或密码错误')
    
    return render_template('login.html')

@app.route('/logout')
@login_required
def logout():
    logout_user()
    return redirect(url_for('index'))

@app.route('/dashboard')
@login_required
def dashboard():
    # 获取今日任务
    today = date.today()
    my_tasks = Task.query.filter_by(
        user_id=current_user.id,
        due_date=today
    ).order_by(Task.created_at.desc()).all()
    
    # 获取我监督的人的任务
    supervised_users = Supervision.query.filter_by(
        supervisor_id=current_user.id,
        status='active'
    ).all()
    
    supervised_tasks = []
    for sup in supervised_users:
        tasks = Task.query.filter_by(
            user_id=sup.supervised_id,
            due_date=today
        ).all()
        for task in tasks:
            task.owner_name = sup.supervised.username
            supervised_tasks.append(task)
    
    # 获取监督我的人
    my_supervisors = Supervision.query.filter_by(
        supervised_id=current_user.id,
        status='active'
    ).all()
    
    return render_template('dashboard.html', 
                         my_tasks=my_tasks,
                         supervised_tasks=supervised_tasks,
                         my_supervisors=my_supervisors,
                         now=dt.now())

# API路由
@app.route('/api/tasks', methods=['GET', 'POST'])
@login_required
def tasks():
    if request.method == 'POST':
        data = request.get_json()
        task = Task(
            title=data['title'],
            description=data.get('description', ''),
            user_id=current_user.id,
            due_date=date.today()
        )
        db.session.add(task)
        db.session.commit()
        return jsonify({'success': True, 'task_id': task.id})
    
    # GET请求
    tasks = Task.query.filter_by(user_id=current_user.id).order_by(Task.created_at.desc()).all()
    return jsonify([{
        'id': t.id,
        'title': t.title,
        'description': t.description,
        'is_completed': t.is_completed,
        'completed_at': t.completed_at.isoformat() if t.completed_at else None,
        'due_date': t.due_date.isoformat(),
        'proofs': [{'id': p.id, 'image_path': p.image_path} for p in t.proofs]
    } for t in tasks])

@app.route('/api/tasks/<int:task_id>/complete', methods=['POST'])
@login_required
def complete_task(task_id):
    task = Task.query.get_or_404(task_id)
    
    # 检查权限（任务所有者或被监督者的监督者）
    supervision = Supervision.query.filter_by(
        supervisor_id=current_user.id,
        supervised_id=task.user_id,
        status='active'
    ).first()
    
    if task.user_id != current_user.id and not supervision:
        return jsonify({'success': False, 'error': '无权操作'}), 403
    
    task.is_completed = True
    task.completed_at = datetime.utcnow()
    db.session.commit()
    
    return jsonify({'success': True})

@app.route('/api/tasks/<int:task_id>/proof', methods=['POST'])
@login_required
def upload_proof(task_id):
    task = Task.query.get_or_404(task_id)
    
    if task.user_id != current_user.id:
        return jsonify({'success': False, 'error': '无权操作'}), 403
    
    if 'proof_image' not in request.files:
        return jsonify({'success': False, 'error': '没有文件'}), 400
    
    file = request.files['proof_image']
    if file.filename == '':
        return jsonify({'success': False, 'error': '未选择文件'}), 400
    
    if file:
        filename = secure_filename(file.filename)
        unique_filename = f"{uuid.uuid4()}_{filename}"
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_filename)
        file.save(filepath)
        
        proof = TaskProof(
            task_id=task_id,
            image_path=f"uploads/{unique_filename}",
            description=request.form.get('description', '')
        )
        db.session.add(proof)
        db.session.commit()
        
        return jsonify({'success': True, 'proof_id': proof.id})

@app.route('/api/supervisions', methods=['GET', 'POST'])
@login_required
def supervisions():
    if request.method == 'POST':
        data = request.get_json()
        username = data.get('username')
        
        user_to_supervise = User.query.filter_by(username=username).first()
        if not user_to_supervise:
            return jsonify({'success': False, 'error': '用户不存在'}), 404
        
        if user_to_supervise.id == current_user.id:
            return jsonify({'success': False, 'error': '不能监督自己'}), 400
        
        # 检查是否已存在
        existing = Supervision.query.filter_by(
            supervisor_id=current_user.id,
            supervised_id=user_to_supervise.id
        ).first()
        
        if existing:
            return jsonify({'success': False, 'error': '已经存在监督关系'}), 400
        
        supervision = Supervision(
            supervisor_id=current_user.id,
            supervised_id=user_to_supervise.id
        )
        db.session.add(supervision)
        db.session.commit()
        
        return jsonify({'success': True})
    
    # GET请求
    my_supervisions = Supervision.query.filter_by(supervisor_id=current_user.id).all()
    return jsonify([{
        'id': s.id,
        'supervised_username': s.supervised.username,
        'status': s.status,
        'created_at': s.created_at.isoformat()
    } for s in my_supervisions])

@app.route('/api/tasks/<int:task_id>/comments', methods=['GET', 'POST'])
@login_required
def task_comments(task_id):
    task = Task.query.get_or_404(task_id)
    
    if request.method == 'POST':
        data = request.get_json()
        
        # 检查权限
        supervision = Supervision.query.filter_by(
            supervisor_id=current_user.id,
            supervised_id=task.user_id,
            status='active'
        ).first()
        
        if task.user_id != current_user.id and not supervision:
            return jsonify({'success': False, 'error': '无权评论'}), 403
        
        comment = Comment(
            task_id=task_id,
            user_id=current_user.id,
            content=data['content']
        )
        db.session.add(comment)
        db.session.commit()
        
        return jsonify({'success': True})
    
    # GET请求
    comments = Comment.query.filter_by(task_id=task_id).order_by(Comment.created_at.desc()).all()
    return jsonify([{
        'id': c.id,
        'username': c.user.username,
        'content': c.content,
        'created_at': c.created_at.isoformat()
    } for c in comments])

@app.route('/api/users/search')
@login_required
def search_users():
    query = request.args.get('q', '')
    users = User.query.filter(
        User.username.contains(query),
        User.id != current_user.id
    ).limit(10).all()
    
    return jsonify([{
        'id': u.id,
        'username': u.username
    } for u in users])

# 生产环境初始化
with app.app_context():
    db.create_all()

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
