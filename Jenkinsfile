pipeline {
  agent any

  triggers { githubPush() }
  options {
    disableConcurrentBuilds()
  }

  environment {
    AWS_REGION = 'us-east-1'
    TRIVY_IMAGE = 'aquasec/trivy:0.69.3'
  }

  stages {
    stage('Tests') {
      steps { sh 'docker build --target test -t mobyra-api:test backend' }
    }

    stage('Build') {
      steps {
        script {
          def account = sh(script: 'aws sts get-caller-identity --query Account --output text', returnStdout: true).trim()
          env.REGISTRY = "${account}.dkr.ecr.${env.AWS_REGION}.amazonaws.com"
          env.TAG = "${env.BUILD_NUMBER}-${env.GIT_COMMIT.take(7)}"
        }
        sh 'docker build -t $REGISTRY/mobyra-api:$TAG backend'
        sh 'docker build -t $REGISTRY/mobyra-web:$TAG frontend'
      }
    }

    stage('Scan Trivy') {
      steps {
        sh '''
          for name in api web; do
            docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v trivy-cache:/root/.cache \
              $TRIVY_IMAGE image --severity HIGH,CRITICAL --exit-code 0 $REGISTRY/mobyra-$name:$TAG
          done
        '''
      }
    }

    stage('Push ECR') {
      steps {
        sh '''
          aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $REGISTRY
          for name in api web; do
            docker push $REGISTRY/mobyra-$name:$TAG
            docker tag $REGISTRY/mobyra-$name:$TAG $REGISTRY/mobyra-$name:latest
            docker push $REGISTRY/mobyra-$name:latest
          done
        '''
      }
    }

    stage('Deploy EKS') {
      steps {
        withCredentials([file(credentialsId: 'kubeconfig', variable: 'KUBECONFIG')]) {
          sh '''
            kubectl -n mobyra set image deployment/api api=$REGISTRY/mobyra-api:$TAG init-uploads=$REGISTRY/mobyra-api:$TAG
            kubectl -n mobyra set image deployment/web web=$REGISTRY/mobyra-web:$TAG
            if ! { kubectl -n mobyra rollout status deployment/api --timeout=180s &&
                   kubectl -n mobyra rollout status deployment/web --timeout=180s; }; then
              kubectl -n mobyra rollout undo deployment/api
              kubectl -n mobyra rollout undo deployment/web
              exit 1
            fi
          '''
        }
      }
    }
  }

  post {
    always {
      sh 'docker image prune -f'
      deleteDir()
    }
  }
}
