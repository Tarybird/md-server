$SERVER_IP = "78.17.7.158"
$REMOTE_PATH = "~/projects/md-server"

Write-Host "Deploying MD Server to $SERVER_IP..." -ForegroundColor Cyan

Write-Host "Copying files..." -ForegroundColor Yellow
scp -r src public package.json package-lock.json "root@${SERVER_IP}:${REMOTE_PATH}/"

Write-Host "Restarting on server..." -ForegroundColor Yellow
ssh "root@$SERVER_IP" "cd $REMOTE_PATH && npm install --production && pm2 restart md-server"

Write-Host "Done! MD Server updated." -ForegroundColor Green
Write-Host "URL: https://md.tarybird.ru" -ForegroundColor Cyan
