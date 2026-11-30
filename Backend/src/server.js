require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");
const routes = require("./routes");
const { errorHandler } = require("./middleware/error.middleware");
const config = require("./config");
const { startOutputCleanup } = require("./services/output-cleanup.service");
console.log("🔑 DEBUG - GEMINI KEY:", process.env.GEMINI_API_KEY ? `LOADED (Starts with: ${process.env.GEMINI_API_KEY.substring(0, 6)}...)` : "NOT FOUND (undefined)");

const app = express();
app.set('trust proxy', 1); // required on Render so req.ip is the real client IP, not Render's proxy
// ensure upload dirs
for (const d of ["uploads/temp", "uploads/outputs"]) {
  fs.mkdirSync(path.join(__dirname, "..", d), { recursive: true });
}

// 👇 ADD THIS LINE to serve the preview PNGs from the public/previews folder
app.use("/previews", express.static(path.join(__dirname, "..", "public", "previews")));
app.use("/templates", express.static(path.join(__dirname, "..", "public","templates")));
app.use(
  cors({
    origin: [
      "https://projectx.iamanish.in",
      "http://localhost:5173",
      "http://localhost:3000",
      "https://projectx.landing.iamanish.in",
    ],
  })
);
app.use(
  "/api/payment/webhook",
  express.raw({ type: "application/json" })
);

// app.get('/code', (req, res) => {
//     res.type('text/plain');

// //     res.send(`
// // =============================
// //       AWS PRACTICALS
// // =============================

// // 1. APACHE SETUP
// // -----------------------------
// // #!/bin/bash
// // apt update -y
// // apt install apache2 -y

// // myip=$(hostname -I | awk '{print $1}')

// // echo "<h1>Hello from $myip</h1>" > /var/www/html/index.html

// // systemctl start apache2
// // systemctl enable apache2


// // 2. EBS CREATE AND MOUNT
// // -----------------------------
// // lsblk
// // sudo mkfs -t ext4 /dev/nvme1n1
// // sudo mkdir -p /data
// // sudo mount /dev/nvme1n1 /data
// // df -h

// // echo "hello from 2503-anish" | sudo tee /data/ebs.txt
// // cat /data/ebs.txt
// // ls -l /data


// // 3. EBS SNAPSHOT RESTORE
// // -----------------------------
// // lsblk
// // sudo mkdir -p /data
// // sudo mount /dev/nvme1n1 /data
// // df -h
// // cat /data/ebs.txt
// // ls -l /data


// // 4. S3 BUCKET POLICY
// // -----------------------------
// // {
// //   "Version": "2012-10-17",
// //   "Statement": [
// //     {
// //       "Sid": "Statement1",
// //       "Effect": "Allow",
// //       "Principal": "*",
// //       "Action": ["s3:GetObject"],
// //       "Resource": "arn:aws:s3:::20240802503-anish-s3-bucket/*",
// //       "Condition": {
// //         "StringEquals": {
// //           "s3:ExistingObjectTag/access": "public"
// //         }
// //       }
// //     }
// //   ]
// // }

// // {
// //     "Version": "2012-10-17",
// //     "Statement": [
// //         {
// //             "Sid": "PublicReadOnlyForPublicFolder",
// //             "Effect": "Allow",
// //             "Principal": "*",
// //             "Action": "s3:GetObject",
// //             "Resource": "arn:aws:s3:::sujal-s3-practical/Public/*"
// //         }
// //     ]
// // }

// // 5. EFS INSTANCE 1
// // -----------------------------
// // sudo apt update
// // sudo apt install -y nfs-common
// // sudo mkdir -p /mnt/efs
// // sudo mount -t nfs4 -o nfsvers=4.1 fs-0c68184ebcee2a49d.efs.us-east-1.amazonaws.com:/ /mnt/efs
// // df -h
// // ls -l /mnt/efs
// // echo "hello from 2503-anish" | sudo tee /mnt/efs/anish-test.txt


// // 6. EFS INSTANCE 2
// // -----------------------------
// // sudo apt update
// // sudo apt install -y nfs-common
// // sudo mkdir -p /mnt/efs
// // sudo mount -t nfs4 -o nfsvers=4.1 fs-0c68184ebcee2a49d.efs.us-east-1.amazonaws.com:/ /mnt/efs
// // df -h
// // ls -l /mnt/efs
// // cat /mnt/efs/anish-test.txt
// // sudo touch /mnt/efs/anish-instance2.txt
// // ls -l /mnt/efs

// // =============================
// //        END OF PRACTICALS
// // =============================
// //     `);

// });




app.get('/code', (req, res) => {
    res.type('text/plain');

    res.send(`
=============================
       AWS RDS PRACTICAL
=============================

sudo apt update
sudo apt install mysql-client -y

wget https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem

ls -l global-bundle.pem
//from the rds code not this one
mysql -h <RDS-ENDPOINT> -P 3306 -u admin -p --ssl-ca=global-bundle.pem --ssl-mode=VERIFY_IDENTITY

CREATE DATABASE anishdb;

USE anishdb;

CREATE TABLE students (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100),
    email VARCHAR(100),
    course VARCHAR(50)
);

INSERT INTO students (name, email, course)
VALUES
('Anish', 'anish@gmail.com', 'Cloud Computing'),
('Sujal', 'sujal@gmail.com', 'AWS'),
('Amit', 'amit@gmail.com', 'DevOps');

SELECT * FROM students;

SHOW DATABASES;

SHOW TABLES;

DESCRIBE students;

SHOW STATUS LIKE 'Ssl_cipher';


=============================
       AWS INSPECTOR
=============================

import json
import os
import paramiko

def lambda_handler(event, context):
    print("Hello world")
    os.system("ssh -h")


=============================
       PYTHON 3.11
=============================


=============================
    LAMBDA SRC TO DST BKT
=============================

import boto3
import urllib.parse
from datetime import datetime, timezone

s3 = boto3.client('s3')

DEST_BUCKET = 'anish2503-dest'

def lambda_handler(event, context):

    for record in event['Records']:

        source_bucket = record['s3']['bucket']['name']

        source_key = urllib.parse.unquote_plus(
            record['s3']['object']['key']
        )

        timestamp = datetime.now(timezone.utc).strftime(
            '%Y%m%d-%H%M%S'
        )

        filename = source_key.split('/')[-1]

        destination_key = f"{timestamp}-{filename}"

        s3.copy_object(
            Bucket=DEST_BUCKET,
            CopySource={
                'Bucket': source_bucket,
                'Key': source_key
            },
            Key=destination_key
        )

        print(f"File copied successfully: {destination_key}")

    return {
        'statusCode': 200,
        'body': 'File copied successfully'
    }


    `);

});



app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true }));
app.get("/health", (req, res) => {
  res.status(200).json({ message: "ok" });
});
if (config.nodeEnv !== "test") app.use(morgan("dev"));
const cleanupRoutes = require("./routes/cleanup.routes");
app.use("/api", cleanupRoutes);

// serve generated docx files
app.use("/files", express.static(path.join(__dirname, "..", "uploads/outputs")));

app.use("/api", routes);

app.use(errorHandler);

if (config.nodeEnv !== "test") {
  app.listen(config.port, () => {
    startOutputCleanup();
    console.log(`🚀 Server running on http://localhost:${config.port}`);
    console.log(`🔐 Auth middleware: ${config.authMiddlewareEnabled ? "ENABLED" : "DISABLED (testing mode)"}`);
  });
}

module.exports = app;

