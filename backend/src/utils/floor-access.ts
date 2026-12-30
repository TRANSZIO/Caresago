import { prisma } from '../config/database';

/**
 * Prevent machine usage when its assigned floor is inactive.
 * Machines without a floor assignment retain their existing behavior.
 */
export async function assertMachineFloorActive(floorId: number | null | undefined): Promise<void> {
  if (floorId == null) return;

  const floor = await prisma.floor.findUnique({
    where: { id: floorId },
    select: { floor_name: true, status: true },
  });

  if (!floor) {
    throw new Error('Machine cannot be used because its assigned floor was not found.');
  }

  if (String(floor.status).toUpperCase() !== 'ACTIVE') {
    throw new Error(
      `Machine cannot be used because floor "${floor.floor_name}" is inactive.`
    );
  }
}
