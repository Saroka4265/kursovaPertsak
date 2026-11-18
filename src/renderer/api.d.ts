// Типи для window.api (самі функції в preload.ts)

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface Window {
  api: {
    ping(): Promise<{ electron: string; node: string; chrome: string }>;
    connectTeams(mode: 'profile' | 'cdp'): Promise<boolean>;
    refreshTeams(): Promise<void>;
    onTeams(callback: (names: string[]) => void): void;
    pickFiles(): Promise<string[]>;
    clearFiles(): Promise<void>;
    uploadToTeams(teams: string[]): Promise<void>;
    askAi(history: ChatTurn[]): Promise<{ text?: string; error?: string }>;
    onLog(callback: (text: string) => void): void;
  };
}
