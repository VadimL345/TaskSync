import React, { useState, useRef, useEffect } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ChevronDown, Plus, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const WorkspaceSwitcher: React.FC = () => {
  const { workspaces, activeWorkspace, setActiveWorkspace } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!activeWorkspace) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 hover:bg-white/50 px-3 py-2 rounded-lg transition-colors border border-transparent hover:border-gray-200 group"
      >
        <div className="w-8 h-8 bg-indigo-100 text-indigo-700 rounded-lg flex items-center justify-center font-bold text-sm">
          {activeWorkspace.name.substring(0, 2).toUpperCase()}
        </div>
        <div className="text-left hidden sm:block">
          <div className="text-sm font-semibold text-gray-900 leading-tight">
            {activeWorkspace.name}
          </div>
          <div className="text-xs text-gray-500 capitalize">{activeWorkspace.role}</div>
        </div>
        <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600 ml-1" />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-50 animate-[slideIn_0.1s_ease-out]">
          <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
            Workspaces
          </div>
          
          <div className="max-h-[300px] overflow-y-auto">
            {workspaces.map((workspace) => (
              <button
                key={workspace._id}
                onClick={() => {
                  setActiveWorkspace(workspace.slug);
                  setIsOpen(false);
                  navigate('/'); // Navigate to board if somewhere else
                }}
                className={`w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-gray-50 transition-colors ${
                  activeWorkspace._id === workspace._id ? 'bg-indigo-50/50' : ''
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm ${
                  activeWorkspace._id === workspace._id 
                    ? 'bg-indigo-600 text-white' 
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {workspace.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className={`text-sm font-medium ${
                    activeWorkspace._id === workspace._id ? 'text-indigo-900' : 'text-gray-700'
                  }`}>
                    {workspace.name}
                  </div>
                  <div className="text-xs text-gray-400 capitalize">{workspace.role}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="border-t border-gray-100 mt-2 pt-2 px-2">
            <button
              onClick={() => {
                setIsOpen(false);
                navigate('/create-workspace');
              }}
              className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Create Workspace
            </button>
            
            {activeWorkspace.role === 'owner' && (
              <button
                onClick={() => {
                  setIsOpen(false);
                  navigate(`/w/${activeWorkspace.slug}/settings`);
                }}
                className="w-full text-left px-3 py-2 text-sm text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-2 mt-1"
              >
                <Settings className="w-4 h-4" />
                Workspace Settings
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkspaceSwitcher;
