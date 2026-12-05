#!/bin/bash
set -eux
dnf install -y docker
systemctl enable --now docker

# Mémoire d'échange pour la compilation du frontend
dd if=/dev/zero of=/swapfile bs=1M count=4096
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap defaults 0 0' >> /etc/fstab

mkdir -p /opt/jenkins
cat > /opt/jenkins/Dockerfile <<'DOCKERFILE'
${dockerfile}
DOCKERFILE
docker build -t mobyra-jenkins /opt/jenkins
docker run -d --name jenkins --restart unless-stopped \
  -p 8080:8080 \
  -v jenkins_home:/var/jenkins_home \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --group-add "$(stat -c %g /var/run/docker.sock)" \
  mobyra-jenkins
