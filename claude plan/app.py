"""
[UI Engineer] 나만의 로컬 RAG 챗봇 - Streamlit UI
Ollama + ChromaDB + LangChain 기반, 완전 로컬 실행 (API 키 불필요)

실행: streamlit run app.py
"""
import os
import tempfile
import streamlit as st

from rag.loader import load_from_folder, load_uploaded_file
from rag.vectorstore import (
    build_vectorstore,
    load_vectorstore,
    reset_vectorstore,
    get_embeddings,
)
from rag.retriever import get_retriever
from llm.chain import ask, is_ollama_running, list_ollama_models

# ── 페이지 설정 ─────────────────────────────────────────────────────────────
st.set_page_config(
    page_title="나만의 RAG 챗봇",
    page_icon="🤖",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ── CSS 커스텀 ───────────────────────────────────────────────────────────────
st.markdown("""
<style>
.stChatMessage { border-radius: 12px; }
.source-box {
    background: #1e1e2e;
    border-left: 3px solid #6366f1;
    padding: 8px 12px;
    border-radius: 0 8px 8px 0;
    font-size: 0.82rem;
    color: #a0a0b0;
    margin-top: 4px;
}
</style>
""", unsafe_allow_html=True)

# ── 사이드바 ─────────────────────────────────────────────────────────────────
with st.sidebar:
    st.title("🤖 RAG 챗봇 설정")
    st.divider()

    # Ollama 상태 확인
    if is_ollama_running():
        st.success("✅ Ollama 실행 중")
        models = list_ollama_models()
        if models:
            selected_model = st.selectbox(
                "🧠 모델 선택",
                options=models,
                index=0,
            )
        else:
            st.warning("모델이 없습니다.\n터미널에서: `ollama pull llama3.2`")
            selected_model = "llama3.2"
    else:
        st.error("❌ Ollama 미실행\n터미널에서: `ollama serve`")
        selected_model = "llama3.2"

    st.divider()

    # 문서 업로드
    st.subheader("📂 문서 업로드")
    uploaded_files = st.file_uploader(
        "PDF 또는 TXT 파일",
        type=["pdf", "txt", "md"],
        accept_multiple_files=True,
        label_visibility="collapsed",
    )

    if uploaded_files and st.button("🔄 문서 인덱싱", use_container_width=True):
        with st.spinner("문서를 처리하는 중…"):
            all_docs = []
            for uf in uploaded_files:
                # 임시 파일로 저장 후 로드
                ext = os.path.splitext(uf.name)[1]
                with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
                    tmp.write(uf.read())
                    tmp_path = tmp.name
                try:
                    docs = load_uploaded_file(tmp_path, uf.name)
                    all_docs.extend(docs)
                    st.caption(f"✅ {uf.name} ({len(docs)}페이지)")
                except Exception as e:
                    st.caption(f"❌ {uf.name}: {e}")
                finally:
                    os.unlink(tmp_path)

            if all_docs:
                build_vectorstore(all_docs)
                st.session_state.vectorstore = load_vectorstore()
                st.success(f"✅ {len(all_docs)}개 문서 인덱싱 완료!")
                st.rerun()

    # docs/ 폴더에서 자동 로드
    st.divider()
    st.subheader("📁 docs/ 폴더 로드")
    if st.button("📥 폴더 문서 로드", use_container_width=True):
        with st.spinner("docs/ 폴더를 스캔하는 중…"):
            docs, loaded, failed = load_from_folder("./docs")
            if docs:
                build_vectorstore(docs)
                st.session_state.vectorstore = load_vectorstore()
                for f in loaded:
                    st.caption(f"✅ {f}")
                for f in failed:
                    st.caption(f"❌ {f}")
                st.success(f"{len(loaded)}개 파일 로딩 완료!")
                st.rerun()
            else:
                st.warning("docs/ 폴더에 파일이 없습니다.")

    # 지식베이스 초기화
    st.divider()
    if st.button("🗑️ 지식베이스 초기화", use_container_width=True, type="secondary"):
        reset_vectorstore()
        st.session_state.vectorstore = None
        st.session_state.messages = []
        st.success("초기화 완료!")
        st.rerun()

    # 현재 지식베이스 상태
    vs = st.session_state.get("vectorstore") or load_vectorstore()
    if vs:
        count = vs._collection.count()
        st.info(f"📚 지식베이스: **{count}개** 청크 저장됨")

# ── 세션 상태 초기화 ──────────────────────────────────────────────────────────
if "messages" not in st.session_state:
    st.session_state.messages = []

if "vectorstore" not in st.session_state:
    st.session_state.vectorstore = load_vectorstore()

# ── 메인 화면 ─────────────────────────────────────────────────────────────────
st.title("🤖 나만의 로컬 RAG 챗봇")
st.caption("Ollama + ChromaDB 기반 · 완전 오프라인 · API 키 불필요")

# 이전 대화 표시
for msg in st.session_state.messages:
    with st.chat_message(msg["role"]):
        st.markdown(msg["content"])
        if msg.get("sources"):
            with st.expander("📄 참고 문서"):
                for src in msg["sources"]:
                    st.markdown(
                        f'<div class="source-box">'
                        f'<b>{src["source"]}</b><br>{src["content"]}'
                        f"</div>",
                        unsafe_allow_html=True,
                    )

# 질문 입력
if prompt := st.chat_input("문서에 대해 질문하세요…"):
    # 사용자 메시지 추가
    st.session_state.messages.append({"role": "user", "content": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)

    # AI 답변
    with st.chat_message("assistant"):
        vs = st.session_state.get("vectorstore")

        if not is_ollama_running():
            answer = "❌ Ollama가 실행되지 않습니다. 터미널에서 `ollama serve`를 실행해주세요."
            st.error(answer)

        elif vs is None:
            answer = "📂 아직 문서가 없습니다. 왼쪽 사이드바에서 문서를 업로드해주세요."
            st.warning(answer)

        else:
            with st.spinner("생각 중…"):
                try:
                    retriever = get_retriever(vs)
                    result = ask(prompt, retriever, model_name=selected_model)

                    answer = result["answer"]
                    source_docs = result.get("source_documents", [])

                    st.markdown(answer)

                    # 출처 표시
                    sources = []
                    if source_docs:
                        with st.expander("📄 참고 문서"):
                            for doc in source_docs:
                                src_name = doc.metadata.get("source", "알 수 없음")
                                preview = doc.page_content[:250].replace("\n", " ")
                                sources.append({"source": src_name, "content": preview})
                                st.markdown(
                                    f'<div class="source-box">'
                                    f"<b>{src_name}</b><br>{preview}…"
                                    f"</div>",
                                    unsafe_allow_html=True,
                                )
                except Exception as e:
                    answer = f"오류가 발생했습니다: {e}"
                    sources = []
                    st.error(answer)

        st.session_state.messages.append({
            "role": "assistant",
            "content": answer,
            "sources": sources if "sources" in dir() else [],
        })
