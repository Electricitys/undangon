"use client";

import { Editor } from "grapesjs";

export type VariableMeta = {
  label?: string; // human label e.g. "User name"
  type: string;
};

export type Variable = {
  _meta: VariableMeta;
  id?: string;
  name?: string;
  [key: string]: Variable | VariableMeta | string | undefined;
};

/**
 * A robust VariableManager that manages a nested tree of Variables.
 * Supports lodash-style path access for getting/setting/removing variables.
 */
export class VariableManager {
  private vars: Variable = { _meta: { type: "root" } };
  private subs: Set<(vars: Variable) => void> = new Set();

  constructor(
    public editor: Editor,
    initial?: Variable
  ) {
    if (initial) this.setState(initial);
  }

  /**
   * Get the current full variable tree.
   */
  getState(): Variable {
    return cloneDeep(this.vars);
  }

  /**
   * Replace the full variable tree.
   */
  setState(next: Variable) {
    this.vars = cloneDeep(next);
    this.publish();
  }

  /**
   * Return a deep clone for safe external use.
   */
  toJSON(): Variable {
    return this.getState();
  }

  /**
   * Get a variable (or value) by lodash-style path.
   * e.g. "user.address.city"
   */
  get(path: string): any {
    return get(this.vars, path);
  }

  /**
   * Add or set a variable node at a given path.
   * Automatically creates intermediate nodes if needed.
   */
  set(path: string, value: any) {
    set(this.vars, path, cloneDeep(value));
    this.publish();
  }

  /**
   * Update existing variable node by shallow merge.
   * Throws if the target path does not exist.
   */
  update(path: string, patch: Partial<Variable>) {
    if (!has(this.vars, path)) {
      throw new Error(`Variable path not found: ${path}`);
    }
    const existing = get(this.vars, path);
    const merged = { ...existing, ...patch };
    set(this.vars, path, merged);
    this.publish();
  }

  /**
   * Remove a variable or subtree by path.
   */
  remove(path: string) {
    if (!has(this.vars, path)) return false;
    unset(this.vars, path);
    this.publish();
    return true;
  }

  /**
   * Clear the variable tree (preserves root meta).
   */
  clear() {
    const rootMeta = this.vars._meta;
    this.vars = { _meta: rootMeta };
    this.publish();
  }

  /**
   * Subscribe to variable changes (returns unsubscribe).
   */
  subscribe(cb: (vars: Variable) => void) {
    this.subs.add(cb);
    cb(this.getState());
    return () => this.subs.delete(cb);
  }

  /**
   * Notify all subscribers + GrapesJS listeners.
   */
  private publish() {
    const snapshot = this.getState();
    this.subs.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {
        /* no-op */
      }
    });
    this.editor.trigger("variable:changed", snapshot);
  }
}
