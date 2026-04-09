"""
[RAG Engineer] ChromaDB 벡터스토어 관리
문서 청킹 → 임베딩 → ChromaDB 저장/로드를 담당한다.
"""
import shutil
from pathlib import Path
from typing import Optional

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma

# 한국어 최적화 임베딩 모델 (첫 실행 시 자동 다운로드 ~400MB)
EMBEDDING_MODEL = "jhgan/ko-sroberta-multitask"
CHROMA_DIR = "./chroma_db"
CHUNK_SIZE = 500
CHUNK_OVERLAP = 50

# 모듈 수준 임베딩 캐시 (Streamlit 재실행마다 재로드 방지)
_embeddings_instance: Optional[HuggingFaceEmbeddings] = None


def get_embeddings() -> HuggingFaceEmbeddings:
    """임베딩 모델 로드 (싱글턴 캐시)"""
    global _embeddings_instance
    if _embeddings_instance is None:
        _embeddings_instance = HuggingFaceEmbeddings(
            model_name=EMBEDDING_MODEL,
            model_kwargs={"device": "cpu"},
            encode_kwargs={"normalize_embeddings": True},
        )
    return _embeddings_instance


def chunk_documents(documents: list) -> list:
    """문서를 청크로 분할한다."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    return splitter.split_documents(documents)


def build_vectorstore(documents: list) -> Chroma:
    """
    문서 청킹 후 ChromaDB에 저장한다.
    기존 DB가 있으면 문서를 추가하고, 없으면 새로 생성한다.
    """
    chunks = chunk_documents(documents)
    emb = get_embeddings()

    if _has_chroma_data():
        db = Chroma(persist_directory=CHROMA_DIR, embedding_function=emb)
        db.add_documents(chunks)
    else:
        db = Chroma.from_documents(
            documents=chunks,
            embedding=emb,
            persist_directory=CHROMA_DIR,
        )
    return db


def _has_chroma_data() -> bool:
    """ChromaDB에 실제 데이터가 있는지 빠르게 확인한다."""
    db_path = Path(CHROMA_DIR)
    if not db_path.exists():
        return False
    # ChromaDB는 chroma.sqlite3 파일에 데이터를 저장한다
    return (db_path / "chroma.sqlite3").exists()


def load_vectorstore() -> Optional[Chroma]:
    """저장된 ChromaDB를 로드한다. 데이터가 없으면 None 반환."""
    if not _has_chroma_data():
        return None
    db = Chroma(persist_directory=CHROMA_DIR, embedding_function=get_embeddings())
    if db._collection.count() == 0:
        return None
    return db


def reset_vectorstore() -> None:
    """ChromaDB를 완전히 초기화한다."""
    if Path(CHROMA_DIR).exists():
        shutil.rmtree(CHROMA_DIR)
