"""
[RAG Engineer] 검색(Retrieval) 로직
벡터스토어에서 질문과 관련된 청크를 찾아 반환한다.
"""
from langchain_community.vectorstores import Chroma
from langchain_core.retrievers import BaseRetriever

TOP_K = 3  # 반환할 최대 청크 수


def get_retriever(vectorstore: Chroma) -> BaseRetriever:
    """
    유사도 기반 retriever를 반환한다.
    search_kwargs["k"] 로 반환 문서 수를 조절한다.
    """
    return vectorstore.as_retriever(
        search_type="similarity",
        search_kwargs={"k": TOP_K},
    )
