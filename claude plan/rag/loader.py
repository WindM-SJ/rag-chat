"""
[RAG Engineer] 문서 로더
PDF, TXT, MD 파일을 읽어 LangChain Document 리스트로 반환한다.
"""
from pathlib import Path
from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain_core.documents import Document

SUPPORTED = {".pdf", ".txt", ".md"}


def load_from_folder(docs_path: str = "./docs") -> list[Document]:
    """
    지정 폴더 안의 모든 지원 파일을 로드한다.
    파일이 없으면 빈 리스트를 반환한다.
    """
    folder = Path(docs_path)
    folder.mkdir(parents=True, exist_ok=True)

    all_docs: list[Document] = []
    loaded_files: list[str] = []
    failed_files: list[str] = []

    for file_path in sorted(folder.iterdir()):
        if file_path.suffix.lower() not in SUPPORTED:
            continue
        try:
            if file_path.suffix.lower() == ".pdf":
                loader = PyPDFLoader(str(file_path))
            else:
                loader = TextLoader(str(file_path), encoding="utf-8")

            docs = loader.load()
            # 출처 메타데이터 보완
            for doc in docs:
                doc.metadata.setdefault("source", file_path.name)

            all_docs.extend(docs)
            loaded_files.append(file_path.name)
        except Exception as exc:
            failed_files.append(f"{file_path.name} ({exc})")

    return all_docs, loaded_files, failed_files


def load_uploaded_file(tmp_path: str, original_name: str) -> list[Document]:
    """
    Streamlit file_uploader가 저장한 임시 파일을 로드한다.
    """
    ext = Path(original_name).suffix.lower()
    try:
        if ext == ".pdf":
            loader = PyPDFLoader(tmp_path)
        else:
            loader = TextLoader(tmp_path, encoding="utf-8")

        docs = loader.load()
        for doc in docs:
            doc.metadata["source"] = original_name
        return docs
    except Exception as exc:
        raise RuntimeError(f"{original_name} 로딩 실패: {exc}") from exc
