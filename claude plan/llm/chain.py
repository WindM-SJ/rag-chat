"""
[LLM Engineer] Ollama LLM + LCEL RAG 체인
LangChain 1.x LCEL 방식 사용. API 키 불필요 (완전 로컬).
Ollama가 실행 중이어야 한다: http://localhost:11434
"""
import requests
from operator import itemgetter
from typing import Optional

from langchain_ollama import ChatOllama
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough, RunnableParallel
from langchain_core.retrievers import BaseRetriever

OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_MODEL = "llama3.2"

RAG_PROMPT = ChatPromptTemplate.from_template("""
당신은 제공된 문서를 바탕으로 정확하게 답변하는 AI 어시스턴트입니다.

[참고 문서]
{context}

[질문]
{question}

[답변 지침]
- 위 문서에 근거하여 답하세요.
- 문서에 없는 내용은 "문서에서 찾을 수 없습니다"라고 말하세요.
- 한국어로 답하세요.

답변:""")


def is_ollama_running() -> bool:
    """Ollama 서버 상태를 확인한다."""
    try:
        resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        return resp.status_code == 200
    except Exception:
        return False


def list_ollama_models() -> list:
    """설치된 Ollama 모델 목록을 반환한다."""
    try:
        resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        return [m["name"] for m in resp.json().get("models", [])]
    except Exception:
        return []


def _format_docs(docs: list) -> str:
    """검색된 문서 청크를 하나의 문자열로 합친다."""
    return "\n\n---\n\n".join(
        f"[출처: {doc.metadata.get('source', '알 수 없음')}]\n{doc.page_content}"
        for doc in docs
    )


def ask(
    question: str,
    retriever: BaseRetriever,
    model_name: str = DEFAULT_MODEL,
) -> dict:
    """
    질문에 대한 답변과 출처 문서를 반환한다.

    Returns:
        {"answer": str, "source_documents": list[Document]}
    """
    llm = ChatOllama(
        model=model_name,
        base_url=OLLAMA_BASE_URL,
        temperature=0,
    )

    # 출처 문서와 답변을 병렬로 가져오는 체인
    rag_chain = RunnableParallel(
        source_documents=retriever,
        answer=(
            RunnableParallel(
                context=retriever | _format_docs,
                question=RunnablePassthrough(),
            )
            | RAG_PROMPT
            | llm
            | StrOutputParser()
        ),
    )

    result = rag_chain.invoke(question)
    return result
