import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';

const SOCKET_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, '') ?? 'http://localhost:5000';

let socket: Socket | null = null;

function getSocket(): Socket {
  if (!socket) socket = io(SOCKET_URL, { autoConnect: false });
  return socket;
}

export interface SocketMember {
  _id: string;
  user: { _id: string; name: string; email: string };
  role: string;
}

interface SocketCallbacks<T extends { _id: string }> {
  onTaskCreated?: (task: T) => void;
  onTaskUpdated?: (task: T) => void;
  onTaskDeleted?: (id: string) => void;
  onMemberAdded?: (data: { member: SocketMember }) => void;
  onMemberRoleUpdated?: (data: { userId: string; role: string }) => void;
  onMemberRemoved?: (data: { userId: string }) => void;
  onWorkspaceDeleted?: (data: { slug: string }) => void;
}

export function useSocket<T extends { _id: string }>(workspaceSlug: string | undefined, callbacks: SocketCallbacks<T>) {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    if (!workspaceSlug) return;

    const s = getSocket();
    if (!s.connected) s.connect();
    s.emit('join:workspace', workspaceSlug);

    const onCreated       = (t: T)                                  => cbRef.current.onTaskCreated?.(t);
    const onUpdated       = (t: T)                                  => cbRef.current.onTaskUpdated?.(t);
    const onDeleted       = (id: string)                            => cbRef.current.onTaskDeleted?.(id);
    const onMemberAdded      = (d: { member: SocketMember })           => cbRef.current.onMemberAdded?.(d);
    const onRoleUpdated      = (d: { userId: string; role: string })   => cbRef.current.onMemberRoleUpdated?.(d);
    const onMemberRemoved    = (d: { userId: string })                 => cbRef.current.onMemberRemoved?.(d);
    const onWorkspaceDeleted = (d: { slug: string })                   => cbRef.current.onWorkspaceDeleted?.(d);

    s.on('task:created',          onCreated);
    s.on('task:updated',          onUpdated);
    s.on('task:deleted',          onDeleted);
    s.on('member:added',          onMemberAdded);
    s.on('member:role-updated',   onRoleUpdated);
    s.on('member:removed',        onMemberRemoved);
    s.on('workspace:deleted',     onWorkspaceDeleted);

    return () => {
      s.emit('leave:workspace', workspaceSlug);
      s.off('task:created',        onCreated);
      s.off('task:updated',        onUpdated);
      s.off('task:deleted',        onDeleted);
      s.off('member:added',        onMemberAdded);
      s.off('member:role-updated', onRoleUpdated);
      s.off('member:removed',      onMemberRemoved);
      s.off('workspace:deleted',   onWorkspaceDeleted);
    };
  }, [workspaceSlug]);
}
