from flask import Flask, render_template, jsonify, request, send_file, Response
from flask_cors import CORS
import yt_dlp
import os
import zipfile
import uuid
import threading
import shutil
import requests as http_requests
from pathlib import Path
from urllib.parse import urlparse

app = Flask(__name__)
CORS(app)

DOWNLOAD_DIR = Path("downloads")
COOKIES_DIR = Path("cookies")
DOWNLOAD_DIR.mkdir(exist_ok=True)
COOKIES_DIR.mkdir(exist_ok=True)

jobs: dict = {}

YDL_COMMON = {
    'quiet': True,
    'no_warnings': True,
    'nocheckcertificate': True,
}


def ydl_opts_base(cookie_path: Path | None = None) -> dict:
    opts = dict(YDL_COMMON)
    if cookie_path and cookie_path.exists():
        opts['cookiefile'] = str(cookie_path)
    return opts


def extract_username_from_url(url: str, cookie_path: Path | None = None) -> str | None:
    """Extract Instagram username from any Instagram URL."""
    url = url.strip()

    # Try yt-dlp for post/reel URLs
    if any(x in url for x in ('/reel/', '/p/', '/tv/')):
        try:
            opts = {**ydl_opts_base(cookie_path), 'skip_download': True}
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=False)
                uid = info.get('uploader_id') or info.get('channel_id') or ''
                if uid:
                    return uid.lstrip('@')
        except Exception:
            pass

    # URL pattern fallback
    parsed = urlparse(url)
    parts = [p for p in parsed.path.strip('/').split('/') if p]
    if parts:
        reserved = {'reel', 'p', 'explore', 'tv', 'reels', 'stories', 'direct', 'ar'}
        if parts[0] == 'stories' and len(parts) > 1:
            return parts[1]
        if parts[0] not in reserved:
            return parts[0]

    return None


def get_profile_info(username: str, cookie_path: Path | None = None) -> dict:
    """Fetch profile metadata using yt-dlp."""
    profile_url = f'https://www.instagram.com/{username}/'
    opts = {
        **ydl_opts_base(cookie_path),
        'extract_flat': True,
        'playlistend': 1,
    }
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(profile_url, download=False)
            if not info:
                return {'error': f'Could not load profile @{username}'}

            return {
                'username': username,
                'full_name': info.get('uploader') or info.get('channel') or username,
                'biography': info.get('description', ''),
                'followers': info.get('channel_follower_count') or 0,
                'following': 0,
                'post_count': info.get('playlist_count') or len(info.get('entries', [])) or 0,
                'profile_pic_url': info.get('thumbnails', [{}])[-1].get('url', '') if info.get('thumbnails') else '',
                'is_private': False,
                'is_verified': False,
            }
    except yt_dlp.utils.DownloadError as e:
        err = str(e)
        if '401' in err or 'login' in err.lower():
            return {'error': 'Instagram requires login. Please upload your cookies.txt file.'}
        if '403' in err:
            return {'error': 'Instagram blocked this request. Try uploading your cookies.txt file.'}
        return {'error': f'Failed to load profile: {err[:200]}'}
    except Exception as e:
        return {'error': str(e)[:200]}


def scrape_job(job_id: str, username: str, max_posts: int, cookie_path: Path | None) -> None:
    job_dir = DOWNLOAD_DIR / job_id / username
    job_dir.mkdir(parents=True, exist_ok=True)

    jobs[job_id].update({'status': 'running', 'progress': 0, 'total': max_posts})

    completed = [0]

    def progress_hook(d: dict) -> None:
        if d['status'] == 'finished':
            completed[0] += 1
            jobs[job_id]['progress'] = completed[0]

    opts = {
        **ydl_opts_base(cookie_path),
        'outtmpl': str(job_dir / '%(upload_date>%Y-%m-%d)s_%(id)s.%(ext)s'),
        'format': 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
        'playlistend': max_posts,
        'writethumbnail': True,
        'writeinfojson': False,
        'progress_hooks': [progress_hook],
        'retries': 3,
        'fragment_retries': 3,
    }

    profile_url = f'https://www.instagram.com/{username}/'

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([profile_url])

        # Package into ZIP
        zip_path = DOWNLOAD_DIR / f'{job_id}.zip'
        with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            for f in job_dir.rglob('*'):
                if f.is_file():
                    zf.write(f, f.relative_to(DOWNLOAD_DIR / job_id))

        shutil.rmtree(DOWNLOAD_DIR / job_id)

        jobs[job_id].update({
            'status': 'done',
            'progress': completed[0],
            'zip_ready': True,
        })

    except yt_dlp.utils.DownloadError as e:
        err = str(e)
        if '401' in err or 'login' in err.lower():
            msg = 'Instagram requires login. Please upload your cookies.txt file and try again.'
        elif '429' in err or 'rate' in err.lower():
            msg = 'Instagram rate limit reached. Wait a few minutes and try again.'
        else:
            msg = f'Download error: {err[:300]}'
        jobs[job_id].update({'status': 'error', 'error': msg})
    except Exception as e:
        jobs[job_id].update({'status': 'error', 'error': str(e)[:300]})
    finally:
        # Clean temp cookie file
        if cookie_path and 'tmp_' in cookie_path.name:
            try:
                cookie_path.unlink()
            except Exception:
                pass


# ──────────────────────────── Routes ────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/upload-cookies', methods=['POST'])
def upload_cookies():
    f = request.files.get('cookies')
    if not f:
        return jsonify({'error': 'No file provided'}), 400

    session_id = f'tmp_{uuid.uuid4().hex}'
    cookie_path = COOKIES_DIR / f'{session_id}.txt'
    f.save(cookie_path)

    # Validate it looks like a Netscape cookie file
    content = cookie_path.read_text(errors='ignore')
    if 'instagram' not in content.lower() and 'Netscape' not in content[:50]:
        cookie_path.unlink()
        return jsonify({'error': 'File does not look like a valid Instagram cookies.txt'}), 400

    return jsonify({'session_id': session_id, 'ok': True})


@app.route('/api/extract', methods=['POST'])
def api_extract():
    data = request.json or {}
    raw = data.get('url', '').strip()
    session_id = data.get('session_id', '')

    if not raw:
        return jsonify({'error': 'URL or username is required'}), 400

    cookie_path = COOKIES_DIR / f'{session_id}.txt' if session_id else None

    # Accept bare username or @username directly (no network call needed)
    if not raw.startswith('http') and '/' not in raw:
        username = raw.lstrip('@').strip()
    else:
        username = extract_username_from_url(raw, cookie_path)

    if not username:
        return jsonify({'error': 'Could not identify an Instagram account from this URL. Try entering the username directly (e.g. "username").'}), 400

    info = get_profile_info(username, cookie_path)
    if 'error' in info:
        # Return partial info so the UI can still proceed with just the username
        return jsonify({**info, 'username': username, 'partial': True})

    return jsonify(info)


@app.route('/api/scrape', methods=['POST'])
def api_scrape():
    data = request.json or {}
    username = data.get('username', '').strip()
    max_posts = max(1, min(int(data.get('max_posts', 50)), 500))
    session_id = data.get('session_id', '')

    if not username:
        return jsonify({'error': 'Username is required'}), 400

    cookie_path = COOKIES_DIR / f'{session_id}.txt' if session_id else None

    job_id = str(uuid.uuid4())
    jobs[job_id] = {
        'status': 'starting',
        'progress': 0,
        'total': max_posts,
        'username': username,
        'zip_ready': False,
    }

    threading.Thread(
        target=scrape_job,
        args=(job_id, username, max_posts, cookie_path),
        daemon=True,
    ).start()

    return jsonify({'job_id': job_id})


@app.route('/api/status/<job_id>')
def api_status(job_id: str):
    job = jobs.get(job_id)
    if not job:
        return jsonify({'error': 'Job not found'}), 404
    return jsonify(job)


@app.route('/api/download/<job_id>')
def api_download(job_id: str):
    job = jobs.get(job_id)
    if not job:
        return jsonify({'error': 'Job not found'}), 404
    if not job.get('zip_ready'):
        return jsonify({'error': 'Download not ready yet'}), 400

    zip_path = DOWNLOAD_DIR / f'{job_id}.zip'
    if not zip_path.exists():
        return jsonify({'error': 'File not found'}), 404

    return send_file(
        zip_path,
        as_attachment=True,
        download_name=f"@{job['username']}_instagram.zip",
    )


@app.route('/api/proxy-pic')
def proxy_pic():
    """Proxy Instagram CDN images to avoid browser CORS."""
    pic_url = request.args.get('url', '')
    if not pic_url:
        return '', 400
    try:
        resp = http_requests.get(pic_url, timeout=8, headers={'User-Agent': 'Mozilla/5.0'})
        return Response(resp.content, content_type=resp.headers.get('Content-Type', 'image/jpeg'))
    except Exception:
        return '', 502


if __name__ == '__main__':
    app.run(debug=False, host='0.0.0.0', port=5001, threaded=True)
