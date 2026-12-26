from fastapi import APIRouter

from app.api.v1.endpoints import auth, farmers, fields, villages

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(villages.router, prefix="/villages", tags=["villages"])
api_router.include_router(farmers.router, prefix="/farmers", tags=["farmers"])
api_router.include_router(fields.router, tags=["fields"])
