## RepOrbis UI direction

Project-wide preference recorded 19 December 2026.

Use Marvel's **Black Panther** film title and dark violet visual style as the reference for the entire RepOrbis application. Aim for a premium cinematic finish and the closest possible visual match to the film's title lettering and black-and-violet atmosphere.

- **Typography** — Match the film title's angular letterforms, proportions, spacing and metallic finish in the RepOrbis wordmark and major headings. Carry that character into interface typography while keeping dense labels, tables and source code legible. Exact font asset selection is pending.
- **Palette and materials** — Use near-black backgrounds, layered dark violet surfaces, luminous violet highlights and restrained metallic silver detailing. Use consistent lighting, depth and fine geometric patterns throughout.
- **Knowledge graph** — Treat the graph as a signature part of the theme. Use a near-black canvas, violet-lit nodes, fine connections and luminous highlighted paths. Extend the treatment to clusters, labels, selection, hover, zoom controls, legends and detail panels. Distinguish relationship states with line styles and symbols as well as color.
- **Coverage** — Apply the same design system to every screen and interaction, including onboarding, navigation, dashboards, repository views, search, chat, code, project management, settings, dialogs, charts, loading, empty and error states. Review new components against this direction at both normal and high data density.

PROBLEM STATEMENT : 
    the project i am aiming to build right now is "MULTI-REPO RAG system".
    simply, if we get a whole codebase which may contain multiple repositories
    we will prpare a RAG system which will answer to all types of questions from the 
    codebase it will retrieve relevent answers with evidences from your codebase you
    provided and display.

I am aiming to cover all types of questions to be answered by the system 
example : 
    Category	What you can ask
1. API Understanding	What APIs are available? Where are they implemented? What parameters do they accept?
2. Execution Flow Tracing	How does a request travel from the frontend to the backend and database?
3. Function & Method Analysis	What does a function do? Where is it called? What functions does it invoke?
4. Cross-Repository Dependencies	Which repositories depend on a particular service, module, or component?
5. Data Flow Analysis	How does data move between functions, services, and databases?
6. Database Understanding	Where are entities, schemas, queries, and database operations defined?
7. Authentication & Authorization	How does authentication work? Where are tokens generated and validated?
8. Event-Driven Flow Analysis	Which services publish and consume events? How do events travel across services?
9. Configuration Analysis	Where are environment variables, configurations, and service connections defined?
10. Error & Debugging Analysis	What could cause a particular error? Where should I investigate?
11. Change Impact Analysis	If I modify a function, API, or shared component, what other parts of the system could be affected?
12. Code Relationship Discovery	Where is a class, function, variable, or interface used across repositories?
13. Testing & Coverage Analysis	Which tests cover a particular function or feature? What tests could be affected by a change?
14. Architecture Understanding	How is the system structured? What are the responsibilities and interactions of its components?
15. Codebase Onboarding	How does the project work? Where should a new developer start?


How i planned to do this ?

Step 1 : ANALYZE GIT NEXUS 
    git-nexus is a tool that is close enough for us to take refrence , it is a kind of single REPO RAG System. using the approach they used to build git-nexus is interesting and we first learn how they tackled the situation of single repo and we learn from it to extend the project scope to MULTI-REPO.

STEP 2 : GIT NEXUS APPROACH 
    stage 1: 
    
