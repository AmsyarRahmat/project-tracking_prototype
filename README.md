# 🛸 NAVIS | Project Proposal

## 1. Executive Summary

Navis is a web application for project tracking designed to maximize user momentum and reduce interface friction. It combines a fast, command-line interface for power users with a traditional point-and-click UI, creating a hybrid system that is both efficient and easy to learn. This proposal outlines the prototype, its underlying design philosophy, and the roadmap for future development.

## 2. Problem Statement

Traditional project management tools often suffer from:

-   **High Click-Debt:** Simple actions require too many clicks and navigation.
-   **Interface Fatigue:** Static, uninspired interfaces lead to decreased user engagement.
-   **Spatial Confusion:** Users get lost in complex menus and nested hierarchies.

## 3. Proposed Solution: The Navis Engine

Navis addresses these issues with a "spatial workspace" that prioritizes speed and intuitive interaction.

### Core Concepts

-   **Hybrid Interface:** A command-bar for rapid input (`/add`, `/go`) and a standard GUI for accessibility.
-   **Kinetic UI:** The interface uses motion and visual cues (e.g., "bouncing" transitions, "breathing" tasks) to provide satisfying, ambient feedback.
-   **Spatial Mapping:** The application is organized geographically (Lobby to the left, Work to the right) to build a mental map for the user.

## 4. Prototype Details

### Current Features

-   **Command Bar:** Instant task management.
-   **Standard CRUD:** Familiar buttons and sidebars.
-   **Sequential Loop:** A "Rapid-Fire" mode for batch-adding tasks.
-   **Kinetic UI:** Features like "Cartoon Swipes" and "Snap-to-Grid" for a tactile feel.

### Technology Stack

| Phase     | Technology          | Purpose         |
| :-------- | :------------------ | :-------------- |
| Prototype | HTML5, CSS3, JS     | Core frontend   |
| Future    | Supabase            | Backend & Auth  |
| Future    | GSAP                | Physics & Anim. |
| Future    | Gemini API          | AI Command      |

## 5. Future Roadmap

### Key Milestones

-   **Cloud Integration:** Transition from browser memory to a **Supabase** backend for live data and real-time sync.
-   **Advanced UI/UX:** Implement "Neon Dust" task deletion effects with **GSAP** and a transparent "Omni-Log" for team history.
-   **AI-Powered Commands:** Use the **Gemini API** to enable natural language shorthand for commands (e.g., `/m` for `/go Marketing`).

## 6. Quick Command Guide

| Command             | Description                         |
| :------------------ | :---------------------------------- |
| `/go [project]`     | Swipe to a specific workspace.      |
| `/add [task]`       | Add a new task to the current list. |
| `create [x] tasks`  | Trigger the rapid-fire add mode.    |
| `Esc`               | Return to the main lobby.           |