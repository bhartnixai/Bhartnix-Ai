from backend.app import FRONTEND_DIR, app


from flask import send_from_directory


@app.route("/")
def homepage():
    return send_from_directory(FRONTEND_DIR, 'home.html')