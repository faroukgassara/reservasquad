import { Controller, Get, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { Public } from 'src/common/decorator/public.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { SystemStatusService } from './system-status.service';

@Controller()
export class SystemController {
  constructor(private readonly system: SystemStatusService) {}

  /** For an uptime monitor: 503 when the API runs but cannot reach its database. */
  @Get('health')
  @Public(true)
  async health() {
    if (!(await this.system.databaseAnswers())) {
      throw new ServiceUnavailableException({ status: 'error', database: 'down' });
    }
    return { status: 'ok', database: 'up' };
  }

  @Get('backoffice/system/status')
  @Roles({ roles: ['ADMIN'] })
  async status() {
    return { statusCode: HttpStatus.OK, data: await this.system.status() };
  }
}
