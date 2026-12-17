import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ClubDetail, ClubMember } from '../src/api/clubs';
import type { MembershipRole } from '../src/api/discover';
import ManageMemberScreen from '../src/screens/ManageMemberScreen';

// Manage a member (M-15, M-16): the Captain makes a Member a Manager and back (FR-37), hands
// over the Captain role (FR-38) and removes members; a Manager can only remove Members (FR-47).
// Only the actions the viewer's current role allows are shown (FR-40).

function member(user_id: number, name: string, role: ClubMember['role']): ClubMember {
  return { user_id, name, role, photo_url: null, department: 'Computer Engineering', study_year: 3, joined_at: '2026-10-15T10:00:00Z' };
}

const CAPTAIN = member(1, 'Mert Kaya', 'captain');
const MANAGER = member(5, 'Zeynep Arslan', 'manager');
const AYSE = member(9, 'Ayşe Demir', 'member');

function club(viewerRole: MembershipRole, members: ClubMember[] = [CAPTAIN, MANAGER, AYSE]): ClubDetail {
  return {
    id: 2,
    name: 'ITU Robotics Team',
    kind: 'project_team',
    category: 'engineering',
    description: null,
    logo_url: null,
    contact_info: null,
    member_count: members.length,
    my_role: viewerRole,
    is_following: false,
    has_pending_membership_request: false,
    members,
    upcoming_events: [],
    past_events: [],
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return { ok: status >= 200 && status < 300, status, statusText: '', json: async () => body } as Response;
}

const fetchMock = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();

const requestKey = (input: RequestInfo | URL, init?: RequestInit) =>
  `${init?.method ?? 'GET'} ${String(input).replace(process.env.EXPO_PUBLIC_API_URL ?? '', '')}`;

function requests() {
  return fetchMock.mock.calls.map(([input, init]) => requestKey(input, init));
}

function sentBody(key: string): unknown {
  const call = fetchMock.mock.calls.filter(([input, init]) => requestKey(input, init) === key).at(-1);
  if (!call) throw new Error(`No ${key} request was made`);
  return JSON.parse(String(call[1]?.body));
}

type Handler = () => Response;
let routes: Record<string, Handler>;
let current: ClubDetail;

beforeEach(() => {
  current = club('captain');
  routes = { 'GET /clubs/2': () => jsonResponse(200, { club: current }) };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const handler = routes[requestKey(input, init)];
    if (!handler) throw new Error(`Unexpected request in test: ${requestKey(input, init)}`);
    return handler();
  });
  globalThis.fetch = fetchMock;
});

function makeCallbacks() {
  return { onBack: jest.fn(), onRemoved: jest.fn(), onOpenProfile: jest.fn(), onSessionEnded: jest.fn() };
}

async function renderManage(userId: number, viewerId: number) {
  const callbacks = makeCallbacks();
  await render(<ManageMemberScreen clubId={2} userId={userId} viewerId={viewerId} {...callbacks} />);
  await screen.findByText('Current role');
  return callbacks;
}

function confirmButton(name: string) {
  const buttons = screen.getAllByRole('button', { name });
  return buttons[buttons.length - 1];
}

describe('ManageMemberScreen for the Captain (M-16, FR-37, FR-38)', () => {
  it('names the member and their role, and opens their profile', async () => {
    const { onOpenProfile } = await renderManage(AYSE.user_id, CAPTAIN.user_id);

    expect(screen.getByRole('header', { name: 'Manage Ayşe Demir' })).toBeOnTheScreen();
    expect(screen.getByText('Member')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'View profile' }));
    expect(onOpenProfile).toHaveBeenCalledWith(AYSE.user_id);
  });

  it('makes a Member a Manager and shows the new role after reloading (FR-37)', async () => {
    routes['PATCH /clubs/2/members/9/role'] = () => {
      current = club('captain', [CAPTAIN, MANAGER, { ...AYSE, role: 'manager' }]);
      return jsonResponse(200, { message: 'Role updated.' });
    };
    await renderManage(AYSE.user_id, CAPTAIN.user_id);
    expect(screen.getByText('Managers can post, create events, edit the club and decide join requests.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Make Manager' }));

    expect(await screen.findByText('Ayşe Demir is now a Manager.')).toBeOnTheScreen();
    expect(sentBody('PATCH /clubs/2/members/9/role')).toEqual({ role: 'manager' });
    expect(await screen.findByRole('button', { name: 'Return to Member' })).toBeOnTheScreen();
    expect(screen.getByText('Manager')).toBeOnTheScreen();
  });

  it('returns a Manager to Member (FR-37)', async () => {
    routes['PATCH /clubs/2/members/5/role'] = () => jsonResponse(200, { message: 'Role updated.' });
    await renderManage(MANAGER.user_id, CAPTAIN.user_id);
    expect(screen.getByText('Managers go back to the rights of a Member.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Return to Member' }));

    expect(await screen.findByText('Zeynep Arslan is a Member again.')).toBeOnTheScreen();
    expect(sentBody('PATCH /clubs/2/members/5/role')).toEqual({ role: 'member' });
  });

  it('asks before handing over the Captain role, then hands it over (FR-38)', async () => {
    routes['POST /clubs/2/captain-handover'] = () => {
      current = club('member', [{ ...CAPTAIN, role: 'member' }, MANAGER, { ...AYSE, role: 'captain' }]);
      return jsonResponse(200, { message: 'Captain role handed over.' });
    };
    await renderManage(AYSE.user_id, CAPTAIN.user_id);
    expect(screen.getByText('You will become a Member.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Hand over Captain role' }));
    expect(screen.getByRole('header', { name: 'Make Ayşe Demir the Captain?' })).toBeOnTheScreen();
    expect(requests()).not.toContain('POST /clubs/2/captain-handover');
    await fireEvent.press(screen.getByRole('button', { name: 'Hand over' }));

    expect(await screen.findByText('Ayşe Demir is now the Captain. You are a Member.')).toBeOnTheScreen();
    expect(sentBody('POST /clubs/2/captain-handover')).toEqual({ new_captain_id: AYSE.user_id });
    // Now a Member, the viewer cannot change the new Captain
    expect(await screen.findByText('Your role in this club cannot change this member.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Make Manager' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hand over Captain role' })).toBeNull();
  });

  it('keeps the role when the hand-over dialog is cancelled', async () => {
    await renderManage(AYSE.user_id, CAPTAIN.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Hand over Captain role' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('header', { name: 'Make Ayşe Demir the Captain?' })).toBeNull();
    expect(requests()).toEqual(['GET /clubs/2']);
  });

  it('asks before removing a member, then removes them and goes back to the list (FR-47)', async () => {
    routes['DELETE /clubs/2/members/9'] = () => jsonResponse(200, { message: 'Member removed.' });
    const { onRemoved } = await renderManage(AYSE.user_id, CAPTAIN.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Remove from club' }));
    expect(screen.getByRole('header', { name: 'Remove Ayşe Demir from ITU Robotics Team?' })).toBeOnTheScreen();
    await fireEvent.press(confirmButton('Remove'));

    await waitFor(() => expect(onRemoved).toHaveBeenCalledTimes(1));
    expect(requests()).toContain('DELETE /clubs/2/members/9');
  });

  it("stays and shows the server's reason when removing fails", async () => {
    routes['DELETE /clubs/2/members/9'] = () => jsonResponse(403, { error: 'You cannot remove this member.' });
    const { onRemoved } = await renderManage(AYSE.user_id, CAPTAIN.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Remove from club' }));
    await fireEvent.press(confirmButton('Remove'));

    expect(await screen.findByText('You cannot remove this member.')).toBeOnTheScreen();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(screen.queryByRole('header', { name: /^Remove Ayşe Demir/ })).toBeNull();
  });

  it("shows the server's reason when a role change fails", async () => {
    routes['PATCH /clubs/2/members/9/role'] = () => jsonResponse(403, { error: 'Only the Captain can change roles.' });
    await renderManage(AYSE.user_id, CAPTAIN.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Make Manager' }));

    expect(await screen.findByText('Only the Captain can change roles.')).toBeOnTheScreen();
    expect(requests().filter((key) => key === 'GET /clubs/2')).toHaveLength(1);
  });

  it('offers nothing for the Captain themself', async () => {
    await renderManage(CAPTAIN.user_id, CAPTAIN.user_id);

    expect(screen.getByText('This is you.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove from club' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hand over Captain role' })).toBeNull();
  });
});

describe('ManageMemberScreen for a Manager (FR-40, FR-47)', () => {
  beforeEach(() => {
    current = club('manager');
  });

  it('only lets a Manager remove a Member, without role changes', async () => {
    await renderManage(AYSE.user_id, MANAGER.user_id);

    expect(screen.getByRole('button', { name: 'Remove from club' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Make Manager' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hand over Captain role' })).toBeNull();
  });

  it.each([
    ['another Manager', member(6, 'Deniz Şahin', 'manager')],
    ['the Captain', CAPTAIN],
  ])('does not let a Manager change %s', async (_who, target) => {
    current = club('manager', [CAPTAIN, MANAGER, member(6, 'Deniz Şahin', 'manager'), AYSE]);
    await renderManage(target.user_id, MANAGER.user_id);

    expect(screen.getByText('Your role in this club cannot change this member.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove from club' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Return to Member' })).toBeNull();
  });
});

describe('ManageMemberScreen when the member cannot be managed', () => {
  it('says a person who left is no longer a member', async () => {
    const callbacks = makeCallbacks();
    await render(<ManageMemberScreen clubId={2} userId={44} viewerId={CAPTAIN.user_id} {...callbacks} />);

    expect(await screen.findByText('This person is no longer a member of ITU Robotics Team.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Manage member' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Remove from club' })).toBeNull();
  });

  it('says the club does not exist for a 404', async () => {
    routes['GET /clubs/2'] = () => jsonResponse(404, { error: 'Club not found.' });
    await render(<ManageMemberScreen clubId={2} userId={9} viewerId={1} {...makeCallbacks()} />);

    expect(await screen.findByText('This club does not exist.')).toBeOnTheScreen();
  });

  it('ends the session when an action answers 401 (FR-15)', async () => {
    routes['PATCH /clubs/2/members/9/role'] = () => jsonResponse(401, { error: 'Your session has ended. Please log in again.' });
    const { onSessionEnded } = await renderManage(AYSE.user_id, CAPTAIN.user_id);

    await fireEvent.press(screen.getByRole('button', { name: 'Make Manager' }));

    await waitFor(() => expect(onSessionEnded).toHaveBeenCalledWith('Your session has ended. Please log in again.'));
  });
});
