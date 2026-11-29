"""在专用 MySQL 5.7.44 实例中创建一次性测试库，验证 V001。"""
from pathlib import Path
import os
import uuid
import pymysql
from pymysql.constants import CLIENT

def rejects(cursor, sql, params, code):
    try:
        cursor.execute(sql, params)
    except pymysql.IntegrityError as error:
        if error.args[0] == code:
            return
        raise
    raise AssertionError(f"expected database error {code}")

def exercise(connection):
    with connection.cursor() as cur:
        cur.execute("INSERT INTO em_line(line_code,name) VALUES ('01','Line 1'),('03','Line 3')")
        cur.execute("INSERT INTO em_asset(line_id,asset_code,kind,name) VALUES (1,'S','station','A'),(2,'S','station','B')")
        meter = """INSERT INTO em_meter(line_id,asset_id,meter_code,source_code,channel_code,multiplier,sample_seconds,unit)
                   VALUES (%s,%s,'M','gw','ch',1,900,'kWh')"""
        rejects(cur, meter, (1,2), 1452)
        cur.execute(meter,(1,1))
        meter_id=cur.lastrowid
        rejects(cur,meter,(1,1),1062)
        cur.execute(meter,(2,2))
        other_meter=cur.lastrowid
        raw = """INSERT INTO em_raw_reading(line_id,meter_id,source_code,message_id,payload_sha,slot_start,received_at,payload)
                 VALUES (1,%s,'lake',%s,SHA2(%s,256),%s,UTC_TIMESTAMP(3),'{}')"""
        reading = """INSERT INTO em_reading(line_id,raw_id,meter_id,metric_code,slot_start,revision,value_num,unit,quality,created_at)
                     VALUES (%s,%s,%s,'energy',%s,%s,12,'kWh',%s,UTC_TIMESTAMP(3))"""
        for i,(minute,revision,quality) in enumerate([(0,1,'ok'),(0,2,'ok'),(15,1,'bad'),(45,1,'ok')]):
            stamp=f'2026-10-01 00:{minute:02d}:00'
            args=(meter_id,str(i),str(i),stamp)
            cur.execute(raw,args)
            source_id=cur.lastrowid
            rejects(cur,raw,args,1062)
            cur.execute(reading,(1,source_id,meter_id,stamp,revision,quality))
            rejects(cur,reading,(2,source_id,other_meter,stamp,revision,quality),1452)
        valid_sql="""SELECT COUNT(*) FROM em_reading r
                     WHERE line_id=1 AND meter_id=%s AND metric_code='energy'
                       AND slot_start >= '2026-10-01' AND slot_start < '2026-10-01 01:00'
                       AND quality='ok' AND NOT EXISTS (
                         SELECT 1 FROM em_reading n WHERE n.line_id=r.line_id AND n.meter_id=r.meter_id
                         AND n.metric_code=r.metric_code AND n.slot_start=r.slot_start AND n.revision>r.revision)"""
        cur.execute(valid_sql,(meter_id,))
        assert cur.fetchone()[0] == 2, "expected two of four slots"
        connection.commit()
        cur.execute("INSERT INTO em_audit(actor_id,target_type,target_id,action_code,request_id,change_json,created_at) VALUES ('qa','case','1','review','rollback','{}',UTC_TIMESTAMP(3))")
        connection.rollback()
        cur.execute("SELECT COUNT(*) FROM em_audit WHERE request_id='rollback'")
        assert cur.fetchone()[0] == 0, "unexpected partial write"

def main():
    connection=pymysql.connect(host=os.getenv("MYSQL_HOST","127.0.0.1"),port=int(os.getenv("MYSQL_PORT","3306")),
                               user=os.getenv("MYSQL_USER","root"),password=os.environ["MYSQL_PASSWORD"],
                               charset="utf8mb4",client_flag=CLIENT.MULTI_STATEMENTS)
    schema="metro_test_"+uuid.uuid4().hex
    created=False
    try:
        with connection.cursor() as cur:
            cur.execute("SELECT VERSION()")
            version=cur.fetchone()[0]
            if version.split("-")[0]!="5.7.44":
                raise RuntimeError(f"Expected MySQL 5.7.44, connected to {version}")
            cur.execute(f"CREATE DATABASE {schema} CHARACTER SET utf8mb4")
            created=True
            connection.select_db(schema)
            ddl=Path(__file__).with_name("V001__energy_core.sql").read_text(encoding="utf-8")
            cur.execute(ddl)
            while cur.nextset():
                pass
            cur.execute("SHOW TABLES")
            tables=cur.fetchall()
            assert len(tables)==22, "incomplete baseline migration"
        exercise(connection)
        print(f"PASS MySQL {version}: {len(tables)} tables, unique keys, tenant FKs, 2/4 slots, rollback")
    finally:
        try:
            if created:
                connection.rollback()
                with connection.cursor() as cur:
                    cur.execute(f"DROP DATABASE {schema}")
        finally:
            connection.close()

if __name__=="__main__":
    main()
