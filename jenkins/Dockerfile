FROM jenkins/jenkins:lts-jdk21
USER root
RUN apt-get update && apt-get install -y awscli docker.io curl \
 && curl -fsSLo /usr/local/bin/kubectl https://dl.k8s.io/release/v1.35.0/bin/linux/amd64/kubectl \
 && chmod +x /usr/local/bin/kubectl
USER jenkins
RUN jenkins-plugin-cli --plugins workflow-aggregator git github credentials-binding
