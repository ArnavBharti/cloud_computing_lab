## Prerequisites

- AWS CLI configured with profile 'arnavbharti'
- Terraform installed
- Java 8+ installed
- SSH client available

## Step 1: Generate SSH Key Pair

```bash
ssh-keygen -t rsa -b 2048 -f mykeypair -N ""
chmod 400 mykeypair
```

## Step 2: Download MovieLens Dataset

```bash
curl -O https://files.grouplens.org/datasets/movielens/ml-latest.zip
unzip ml-latest.zip
ls -lh ml-latest/
```

## Step 3: Deploy Infrastructure

```bash
terraform init
terraform plan
terraform apply
```

## Step 4: Create S3 Bucket

```bash
aws s3 mb s3://2022b1a71585p --profile arnavbharti --region ap-south-1
```

## Step 5: Compile Java Code

```bash
export HADOOP_CLASSPATH=/opt/hadoop/share/hadoop/common/hadoop-common-3.3.6.jar:/opt/hadoop/share/hadoop/mapreduce/hadoop-mapreduce-client-core-3.3.6.jar
javac -classpath $HADOOP_CLASSPATH MovieAnalysis.java
jar cf MovieAnalysis.jar *.class
```

## Step 6: Upload Dataset and JAR to S3

```bash
aws s3 cp ml-latest/ratings.csv s3://2022b1a71585p/input/ --profile arnavbharti --region ap-south-1
aws s3 cp ml-latest/movies.csv s3://2022b1a71585p/input/ --profile arnavbharti --region ap-south-1
aws s3 cp MovieAnalysis.jar s3://2022b1a71585p/jars/ --profile arnavbharti --region ap-south-1
```

## Step 7: List Cluster Instances

```bash
CLUSTER_ID=$(terraform output -raw cluster_id)
aws emr list-instances --cluster-id $CLUSTER_ID --profile arnavbharti --region ap-south-1
```

## Step 8: SSH to Master Node and Execute

```bash
MASTER_DNS=$(terraform output -raw master_public_dns)
ssh -i mykeypair hadoop@$MASTER_DNS
```

## Step 9: On EMR Master Node

```bash
yarn node -list

aws s3 cp s3://2022b1a71585p/input/ /tmp/input/ --recursive
aws s3 cp s3://2022b1a71585p/jars/MovieAnalysis.jar /tmp/

hdfs dfs -mkdir -p /user/hadoop/input
hdfs dfs -mkdir -p /user/hadoop/output

hdfs dfs -put /tmp/input/ratings.csv /user/hadoop/input/
hdfs dfs -put /tmp/input/movies.csv /user/hadoop/input/

hadoop jar /tmp/MovieAnalysis.jar MovieAnalysis /user/hadoop/input/ratings.csv /user/hadoop/input/movies.csv /user/hadoop/output

hdfs dfs -cat /user/hadoop/output/part-r-00000 | head -20
```

## Step 10: View Results

```bash
hdfs dfs -ls /user/hadoop/output/
hdfs dfs -cat /user/hadoop/output/part-r-00000
```

## Cleanup

```bash
terraform destroy
aws s3 rm s3://2022b1a71585p --recursive --profile arnavbharti --region ap-south-1
aws s3 rb s3://2022b1a71585p --profile arnavbharti --region ap-south-1
```
