# ResQ-Safe 360 AI demo (SIMULATED data)

## Run
    pip install fastapi uvicorn scikit-learn pandas joblib numpy
    python train.py
    uvicorn app:app --port 8001
    python rl_demo.py

Test the API in the browser at http://localhost:8001/docs

## Connect to the application (MySQL + Prisma)
1. Add this to `schema.prisma`:

        model InferenceRecord {
          id         String   @id @default(uuid())
          incidentId String
          module     String
          output     Json
          createdAt  DateTime @default(now())
          @@index([incidentId])
        }

2. Run `npx prisma migrate dev --name add_inference_record` on your development database.
   Read what Prisma says first; do not accept a database reset if you need the data.
3. Copy `ai.ts` into the backend. Set `AI_URL=http://localhost:8001`.
4. After saving a report, call `void validateReport(report.id);`
5. Show the latest InferenceRecord on the Admin Dashboard as "AI suggestion (demo)".

## Two day plan
Day 1: run the kit (1 h), understand the code (3 h), add the table and connect validation (4 h).
Day 2: show the suggestion on the dashboard (3 h), team matching screen (3 h),
rehearse and take screenshots (2 h).

## Say this in your viva
- Data is simulated, so scores do not show real-world accuracy.
- AI only recommends; the Operator decides.
- Express alone accesses MySQL.
- Priority is a trained model; team ranking is rule based.
- RL runs only in simulation and is not connected to the app.

## Demo limits
No service authentication, straight-line distance (no road conditions or ETA),
a single result table, and no recorded human decision. These are less than the SRS asks.
