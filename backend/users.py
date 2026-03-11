from pydantic import BaseModel
from typing import Optional
import datetime
import json
import os

# Fake database (JSON file)
DB_FILE = "users.json"

class User(BaseModel):
    username: str
    password: str  # In production, hash this
    created_at: str = datetime.datetime.now().isoformat()

class ChatHistory(BaseModel):
    username: str
    message: str
    response: str
    timestamp: str = datetime.datetime.now().isoformat()

def load_users():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, 'r') as f:
            return json.load(f)
    return {}

def save_users(users):
    with open(DB_FILE, 'w') as f:
        json.dump(users, f, indent=4)

def add_user(username, password):
    users = load_users()
    if username in users:
        return False
    users[username] = {"password": password, "created_at": datetime.datetime.now().isoformat()}
    save_users(users)
    return True

def check_user(username, password):
    users = load_users()
    return username in users and users[username]["password"] == password