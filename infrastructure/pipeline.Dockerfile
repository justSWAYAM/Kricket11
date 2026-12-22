FROM python:3.13-slim
WORKDIR /work
COPY data-pipeline/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY database database
COPY data-pipeline data-pipeline
CMD ["python","data-pipeline/catalog.py"]
