# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a RAG (Retrieval-Augmented Generation) chatbot project. The architecture has not yet been established — this file should be updated as the project takes shape.

## Expected Architecture

A typical RAG chatbot consists of:
- **Ingestion pipeline**: Loads documents → chunks → embeds → stores in vector DB
- **Retrieval**: Embeds user query → similarity search in vector DB → fetch top-k chunks
- **Generation**: Sends retrieved context + query to LLM → streams response to user
- **Frontend**: Chat UI communicating with backend via REST or WebSocket

## Notes

- The project is in its initial state. Update this file once the stack is chosen (language, framework, vector DB, LLM provider).
- Track environment variables in `.env.example` and never commit `.env`.
