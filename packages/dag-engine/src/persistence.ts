import initSqlJs, { type Database } from 'sql.js'
import type { MainTask, SubTask } from './types'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS dag_task (
  task_id    TEXT PRIMARY KEY,
  data       TEXT DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dag_node (
  task_id  TEXT NOT NULL,
  node_id  TEXT NOT NULL,
  state    TEXT NOT NULL,
  data     TEXT DEFAULT '{}',
  PRIMARY KEY (task_id, node_id)
);
`

export class DagPersistence {
  private db: Database

  constructor(db: Database) {
    this.db = db
    this.db.run(SCHEMA)
  }

  saveTask(task: MainTask): void {
    this.db.run('BEGIN')
    try {
      this.db.run(
        'INSERT OR REPLACE INTO dag_task (task_id, data, created_at) VALUES (?, ?, ?)',
        [task.taskId, JSON.stringify(task.data), task.createdAt],
      )
      for (const node of task.nodes) {
        this.saveNodeRow(task.taskId, node)
      }
      this.db.run('COMMIT')
    } catch (err) {
      this.db.run('ROLLBACK')
      throw err
    }
  }

  loadTask(taskId: string): MainTask | null {
    const taskRow = this.db.exec('SELECT data, created_at FROM dag_task WHERE task_id = ?', [taskId])
    if (!taskRow[0] || taskRow[0].values.length === 0) return null

    const [dataStr, createdAt] = taskRow[0].values[0] as [string, string]
    const data = JSON.parse(dataStr)

    const nodeRows = this.db.exec('SELECT node_id, state, data FROM dag_node WHERE task_id = ?', [taskId])
    const nodes: SubTask[] = []
    if (nodeRows[0]) {
      for (const [nodeId, state, nodeDataStr] of nodeRows[0].values as [string, string, string][]) {
        nodes.push({
          nodeId,
          name: '',
          type: '',
          state,
          dependencies: [],
          data: JSON.parse(nodeDataStr),
          nodeDef: null as unknown as SubTask['nodeDef'],
        })
      }
    }

    return { taskId, nodes, data, createdAt }
  }

  saveNode(taskId: string, node: SubTask): void {
    this.db.run('BEGIN')
    try {
      this.saveNodeRow(taskId, node)
      this.db.run('COMMIT')
    } catch (err) {
      this.db.run('ROLLBACK')
      throw err
    }
  }

  deleteTask(taskId: string): void {
    this.db.run('BEGIN')
    try {
      this.db.run('DELETE FROM dag_node WHERE task_id = ?', [taskId])
      this.db.run('DELETE FROM dag_task WHERE task_id = ?', [taskId])
      this.db.run('COMMIT')
    } catch (err) {
      this.db.run('ROLLBACK')
      throw err
    }
  }

  listTaskIds(): string[] {
    const rows = this.db.exec('SELECT task_id FROM dag_task')
    if (!rows[0]) return []
    return rows[0].values.map((row: unknown[]) => row[0] as string)
  }

  /** 获取底层 sql.js Database（用于导出/备份） */
  getDb(): Database {
    return this.db
  }

  private saveNodeRow(taskId: string, node: SubTask): void {
    this.db.run(
      'INSERT OR REPLACE INTO dag_node (task_id, node_id, state, data) VALUES (?, ?, ?, ?)',
      [taskId, node.nodeId, node.state, JSON.stringify(node.data)],
    )
  }
}

export async function createPersistence(dbPath?: string): Promise<DagPersistence> {
  const SQL = await initSqlJs()
  const db = dbPath
    ? new SQL.Database()
    : new SQL.Database()
  const persistence = new DagPersistence(db)

  if (dbPath) {
    const fs = await import('fs')
    if (fs.existsSync(dbPath)) {
      const buf = fs.readFileSync(dbPath)
      ;(db as any).import(buf)
    }
    // 注册自动保存
    const origSaveTask = persistence.saveTask.bind(persistence)
    const origSaveNode = persistence.saveNode.bind(persistence)
    const origDeleteTask = persistence.deleteTask.bind(persistence)

    const flush = () => {
      const data = db.export()
      const dir = dbPath.substring(0, dbPath.lastIndexOf('/'))
      if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(dbPath, Buffer.from(data))
    }

    persistence.saveTask = (task: MainTask) => { origSaveTask(task); flush() }
    persistence.saveNode = (taskId: string, node: SubTask) => { origSaveNode(taskId, node); flush() }
    persistence.deleteTask = (taskId: string) => { origDeleteTask(taskId); flush() }
  }

  return persistence
}

export async function createMemoryPersistence(): Promise<DagPersistence> {
  return createPersistence()
}
