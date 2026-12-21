from fastapi import FastAPI
app = FastAPI(title='Retail Tycoon API', version='0.1.0')

@app.get('/health', name='Мониторинг приложения')
async def health():
    return {'status': 'ok'}



