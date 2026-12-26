from fastapi import APIRouter

api_router = APIRouter()

# Feature routers will be included here as we build each module, e.g.:
# api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
