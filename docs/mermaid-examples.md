# Mermaid examples

One diagram per type. Open this file in Modern MD Editor to see them drawn; click a diagram to see and change its text.

## Flowchart: a data pipeline

```mermaid
flowchart LR
  subgraph Sources
    CRM[(CRM)]
    Pay[(Payments)]
  end
  CRM --> L[Lambda]
  Pay --> L
  L --> B[Bronze]
  B --> S[Silver]
  S --> G[Gold]
  S --> T{Tests pass?}
  T -->|yes| G
  T -->|no| A[Alert the team]
```

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant App
  participant DB as Database
  User->>App: Save file
  App->>DB: Has it changed?
  alt unchanged
    DB-->>App: No
    App-->>User: Saved
  else changed elsewhere
    DB-->>App: Yes
    App--xUser: Refused
  end
  Note over App,DB: Nothing is overwritten
```

## Class

```mermaid
classDiagram
  class Document {
    +String path
    +save() bool
  }
  class Diagram {
    -String source
    +render() Image
  }
  Document "1" *-- "many" Diagram : contains
  Diagram <|-- Flowchart
```

## State

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Review: submit
  Review --> Draft: changes requested
  Review --> Published: approve
  Published --> [*]
```

## Entity relationship

```mermaid
erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_LINE : contains
  CUSTOMER {
    int customer_key PK
    string name
  }
  ORDER {
    int order_key PK
    int customer_key FK
    date ordered_at
  }
```

## Gantt

```mermaid
gantt
  title Release plan
  dateFormat YYYY-MM-DD
  section Build
    Diagrams      :done, a1, 2026-01-05, 5d
    Tests         :active, a2, after a1, 4d
  section Release
    Review        :a3, after a2, 3d
    Release day   :milestone, after a3, 0d
```

## Pie

```mermaid
pie showData
  title Time spent
  "Modelling" : 45
  "Testing" : 30
  "Meetings" : 25
```

## Git history

```mermaid
gitGraph
  commit
  branch feature
  checkout feature
  commit
  commit
  checkout main
  merge feature tag: "v1.1.0"
```

## Mind map

```mermaid
mindmap
  root((Editor))
    Write
      Toolbar
      Slash menu
    Discuss
      Threads
    Show
      Pictures
      Diagrams
```

## Timeline

```mermaid
timeline
  title History
  2024 : Idea
  2025 : First version : Plugin
  2026 : Diagrams
```

## User journey

```mermaid
journey
  title Writing a guide
  section Draft
    Write text: 4: Author
    Draw diagram: 5: Author
  section Review
    Ask AI: 5: Author
    Read: 3: Reviewer, Author
```

## Quadrant

```mermaid
quadrantChart
  title Effort and value
  x-axis Low effort --> High effort
  y-axis Low value --> High value
  quadrant-1 Plan
  quadrant-2 Do now
  quadrant-3 Skip
  quadrant-4 Rethink
  Diagrams: [0.3, 0.8]
  Rewrite: [0.85, 0.35]
```

## Bar and line chart

```mermaid
xychart-beta
  title "Orders per month"
  x-axis [Jan, Feb, Mar, Apr, May]
  y-axis "Orders" 0 --> 100
  bar [30, 45, 60, 72, 90]
  line [25, 40, 58, 75, 88]
```
