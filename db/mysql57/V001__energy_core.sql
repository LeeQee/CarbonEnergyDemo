-- Apply once to an empty MySQL 5.7 database. Times are UTC.
SET NAMES utf8mb4;

CREATE TABLE em_line (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_code VARCHAR(24) NOT NULL,
  name VARCHAR(96) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_code (line_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='线路租户';

CREATE TABLE em_line_grant (
  line_id BIGINT UNSIGNED NOT NULL,
  subject_id VARCHAR(96) NOT NULL,
  capability VARCHAR(48) NOT NULL,
  PRIMARY KEY (line_id,subject_id,capability),
  FOREIGN KEY (line_id) REFERENCES em_line(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='主体的线路能力授权';

CREATE TABLE em_asset (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED NULL,
  asset_code VARCHAR(48) NOT NULL,
  kind VARCHAR(24) NOT NULL,
  name VARCHAR(96) NOT NULL,
  UNIQUE KEY uq_code (line_id,asset_code),
  FOREIGN KEY (line_id, parent_id) REFERENCES em_asset (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='站点系统回路设备层级';

CREATE TABLE em_meter (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  asset_id BIGINT UNSIGNED NOT NULL,
  meter_code VARCHAR(48) NOT NULL,
  source_code VARCHAR(48) NOT NULL,
  channel_code VARCHAR(48) NOT NULL,
  multiplier DECIMAL(16,6) NOT NULL,
  sample_seconds INT UNSIGNED NOT NULL,
  unit VARCHAR(16) NOT NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_code (line_id,meter_code),
  UNIQUE KEY uq_channel (line_id,source_code,channel_code),
  FOREIGN KEY (line_id, asset_id) REFERENCES em_asset (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='表计与采集映射';

CREATE TABLE em_raw_reading (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  meter_id BIGINT UNSIGNED NOT NULL,
  source_code VARCHAR(48) NOT NULL,
  message_id VARCHAR(96) NOT NULL,
  payload_sha CHAR(64) CHARACTER SET ascii NOT NULL,
  slot_start DATETIME(3) NOT NULL,
  received_at DATETIME(3) NOT NULL,
  payload JSON NOT NULL,
  UNIQUE KEY uq_message (line_id,source_code,message_id),
  UNIQUE KEY uq_meter_source (line_id,meter_id,id),
  KEY ix_meter_time (line_id,meter_id,slot_start),
  FOREIGN KEY (line_id, meter_id) REFERENCES em_meter (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='数据湖的原始时段消息';

CREATE TABLE em_reading (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  raw_id BIGINT UNSIGNED NOT NULL,
  meter_id BIGINT UNSIGNED NOT NULL,
  metric_code VARCHAR(48) NOT NULL,
  slot_start DATETIME(3) NOT NULL,
  revision INT UNSIGNED NOT NULL,
  value_num DECIMAL(20,6) NULL,
  unit VARCHAR(16) NOT NULL,
  quality VARCHAR(16) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_revision (line_id,meter_id,metric_code,slot_start,revision),
  UNIQUE KEY uq_raw_metric (line_id,raw_id,metric_code),
  FOREIGN KEY (line_id, meter_id, raw_id) REFERENCES em_raw_reading (line_id, meter_id, id),
  FOREIGN KEY (line_id, meter_id) REFERENCES em_meter (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='标准化读数修订历史';

CREATE TABLE em_meter_event (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  meter_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(32) NOT NULL,
  event_at DATETIME(3) NOT NULL,
  due_at DATETIME(3) NULL,
  details JSON NOT NULL,
  KEY ix_event (line_id,meter_id,kind,event_at),
  FOREIGN KEY (line_id, meter_id) REFERENCES em_meter (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='表计心跳检定轮换与档案';

CREATE TABLE em_collect_task (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  meter_id BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(96) NOT NULL,
  state VARCHAR(24) NOT NULL,
  attempt_count INT UNSIGNED NOT NULL,
  next_attempt DATETIME(3) NULL,
  receipt JSON NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_request (line_id,request_key),
  KEY ix_queue (state,next_attempt),
  FOREIGN KEY (line_id, meter_id) REFERENCES em_meter (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='采集作业与重试回执';

CREATE TABLE em_context_sample (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  asset_id BIGINT UNSIGNED NOT NULL,
  metric_code VARCHAR(48) NOT NULL,
  sample_at DATETIME(3) NOT NULL,
  revision INT UNSIGNED NOT NULL,
  value_num DECIMAL(20,6) NULL,
  unit VARCHAR(16) NOT NULL,
  quality VARCHAR(16) NOT NULL,
  source_ref VARCHAR(128) NOT NULL,
  UNIQUE KEY uq_sample (line_id,asset_id,metric_code,sample_at,revision),
  FOREIGN KEY (line_id, asset_id) REFERENCES em_asset (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='气象客流行车及设备工况';

CREATE TABLE em_definition (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind VARCHAR(32) NOT NULL,
  code VARCHAR(48) NOT NULL,
  version_no INT UNSIGNED NOT NULL,
  state VARCHAR(24) NOT NULL,
  effective_from DATETIME(3) NOT NULL,
  effective_to DATETIME(3) NULL,
  definition_json JSON NOT NULL,
  artifact_sha CHAR(64) CHARACTER SET ascii NULL,
  author_id VARCHAR(96) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_version (kind,code,version_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='中心指标基准碳因子与模型版本';

CREATE TABLE em_config_binding (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  definition_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(32) NOT NULL,
  code VARCHAR(48) NOT NULL,
  condition_key VARCHAR(48) NOT NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_active (line_id,kind,code,condition_key),
  FOREIGN KEY (definition_id) REFERENCES em_definition(id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='线路适用版本';

CREATE TABLE em_snapshot (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(32) NOT NULL,
  window_start DATETIME(3) NOT NULL,
  window_end DATETIME(3) NOT NULL,
  content_sha CHAR(64) CHARACTER SET ascii NOT NULL,
  manifest JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY ix_window (line_id,kind,window_start),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='可回放输入或模型输出';

CREATE TABLE em_analysis_run (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(48) NOT NULL,
  request_key VARCHAR(96) NOT NULL,
  input_id BIGINT UNSIGNED NOT NULL,
  output_id BIGINT UNSIGNED NULL,
  definition_id BIGINT UNSIGNED NOT NULL,
  state VARCHAR(24) NOT NULL,
  error_code VARCHAR(48) NULL,
  created_at DATETIME(3) NOT NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_request (line_id,module_key,request_key),
  FOREIGN KEY (line_id, input_id) REFERENCES em_snapshot (line_id, id),
  FOREIGN KEY (line_id, output_id) REFERENCES em_snapshot (line_id, id),
  FOREIGN KEY (definition_id) REFERENCES em_definition(id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='预测诊断节能健康与策略计算';

CREATE TABLE em_case (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  module_key VARCHAR(48) NOT NULL,
  request_key VARCHAR(96) NOT NULL,
  initial_id BIGINT UNSIGNED NOT NULL,
  accepted_id BIGINT UNSIGNED NULL,
  state VARCHAR(24) NOT NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_case (line_id,module_key,request_key),
  KEY ix_open (line_id,state,created_at),
  FOREIGN KEY (line_id, initial_id) REFERENCES em_snapshot (line_id, id),
  FOREIGN KEY (line_id, accepted_id) REFERENCES em_snapshot (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='预警工单与复核主记录';

CREATE TABLE em_case_action (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  case_id BIGINT UNSIGNED NOT NULL,
  seq_no INT UNSIGNED NOT NULL,
  request_key VARCHAR(96) NOT NULL,
  action_code VARCHAR(24) NOT NULL,
  result_state VARCHAR(24) NOT NULL,
  snapshot_id BIGINT UNSIGNED NOT NULL,
  actor_id VARCHAR(96) NOT NULL,
  note VARCHAR(512) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_seq (line_id,case_id,seq_no),
  UNIQUE KEY uq_retry (line_id,case_id,request_key),
  FOREIGN KEY (line_id, case_id) REFERENCES em_case (line_id, id),
  FOREIGN KEY (line_id, snapshot_id) REFERENCES em_snapshot (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='复核处置复测归档流水';

CREATE TABLE em_strategy (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  asset_id BIGINT UNSIGNED NOT NULL,
  plan_key VARCHAR(64) NOT NULL,
  due_at DATETIME(3) NOT NULL,
  target_kwh DECIMAL(20,6) NOT NULL,
  state VARCHAR(24) NOT NULL,
  receipt_id BIGINT UNSIGNED NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_plan (line_id,plan_key),
  FOREIGN KEY (line_id, asset_id) REFERENCES em_asset (line_id, id),
  FOREIGN KEY (line_id, receipt_id) REFERENCES em_snapshot (line_id, id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='策略计划执行与回执';

CREATE TABLE em_report (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_code VARCHAR(64) NOT NULL,
  version_no INT UNSIGNED NOT NULL,
  kind VARCHAR(32) NOT NULL,
  period_start DATETIME(3) NOT NULL,
  period_end DATETIME(3) NOT NULL,
  state VARCHAR(24) NOT NULL,
  document_sha CHAR(64) CHARACTER SET ascii NULL,
  document_ref VARCHAR(255) NULL,
  lock_version INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_report (report_code,version_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='版本化线网或线路报告';

CREATE TABLE em_report_input (
  report_id BIGINT UNSIGNED NOT NULL,
  line_id BIGINT UNSIGNED NOT NULL,
  snapshot_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (report_id,line_id,snapshot_id),
  FOREIGN KEY (report_id) REFERENCES em_report(id),
  FOREIGN KEY (line_id, snapshot_id) REFERENCES em_snapshot (line_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='报告获授权的线路范围与冻结依据';

CREATE TABLE em_interface_window (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  interface_code VARCHAR(48) NOT NULL,
  window_start DATETIME(3) NOT NULL,
  seconds_total INT UNSIGNED NOT NULL,
  request_count BIGINT UNSIGNED NOT NULL,
  timeout_count BIGINT UNSIGNED NOT NULL,
  error_count BIGINT UNSIGNED NOT NULL,
  latency_sum_ms BIGINT UNSIGNED NOT NULL,
  UNIQUE KEY uq_window (line_id,interface_code,window_start),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='NOCC接口窗口';

CREATE TABLE em_topic_version (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  topic_code VARCHAR(48) NOT NULL,
  version_no INT UNSIGNED NOT NULL,
  state VARCHAR(24) NOT NULL,
  contract_json JSON NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_topic (topic_code,version_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='主题字段契约';

CREATE TABLE em_subscription (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NOT NULL,
  topic_id BIGINT UNSIGNED NOT NULL,
  subscriber VARCHAR(96) NOT NULL,
  state VARCHAR(24) NOT NULL,
  UNIQUE KEY uq_sub (line_id,topic_id,subscriber),
  FOREIGN KEY (topic_id) REFERENCES em_topic_version(id),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scope (line_id, id),
  FOREIGN KEY (line_id) REFERENCES em_line (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='线路订阅者';

CREATE TABLE em_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  line_id BIGINT UNSIGNED NULL,
  actor_id VARCHAR(96) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(96) NOT NULL,
  action_code VARCHAR(32) NOT NULL,
  request_id VARCHAR(64) NOT NULL,
  change_json JSON NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY ix_trace (request_id),
  KEY ix_object (line_id,target_type,target_id,created_at),
  FOREIGN KEY (line_id) REFERENCES em_line(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作及配置变更轨迹';
