# PyInstaller controlled Windows executable build specification
# Build command: pyinstaller smartprint-agent.spec

block_cipher = None

a = Analysis(
    ['smartprint_agent/cli.py'],
    pathex=['.'],
    binaries=[],
    datas=[],
    hiddenimports=['win32print', 'win32con', 'httpx', 'pypdf'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)
pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='smartprint-agent-v1.0.0',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
)
