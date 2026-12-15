# LR-0002: Containers, registries, and Docker Compose networking

**Date:** {{YESTERDAY}}
**Topic:** Containers and Docker fundamentals, Compose networking, and image registries.
**Source:** Course module plus reinforcement session on {{YESTERDAY}}.

## What was learned (new material)
- **Image vs container:** an image is a read-only blueprint; a container is a running instance of an image.
- **Registry:** images are stored and distributed via registries (Docker Hub, ECR, GHCR). `docker push` publishes an image, `docker pull` fetches it.
- **Compose networking:** services on the same default network resolve each other by service name. `ports` publishes a port to the host, `expose` keeps it internal.
- **Volumes and bind mounts:** named volumes persist data that Docker manages; bind mounts map a host path for live source code.

## Open questions
- When to choose named volumes over bind mounts in production.
