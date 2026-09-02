from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.classify import router as classify_router

app = FastAPI(
    title="SIH26162 Industrial Thermal Intelligence API",
    description="Classifies satellite thermal anomalies as industrial fires, "
                "persistent industrial sources, agricultural burns, wildfires, "
                "or unclassified - with evidence and confidence.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(classify_router)


@app.get("/")
def root():
    return {"status": "ok", "service": "sih26162-api"}


@app.get("/health")
def health():
    return {"status": "healthy"}
