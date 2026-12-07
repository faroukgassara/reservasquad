import { Controller, Get, HttpStatus, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import * as swagger from '@nestjs/swagger';
import { ApiBearerAuth, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Roles } from 'src/common/decorator/roles.decorator';
import { ApiPaginationQuery, PaginationQuery } from 'src/common/decorator/pagination-query.decorator';
import { PaginationData } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { PortalAccess, ProfessorPortalService } from './professor-portal.service';

const ACCESS_VALUES: PortalAccess[] = ['ACTIVE', 'INVITED', 'NONE'];

class FetchPortalAccountsDto {
  @ApiPropertyOptional({ enum: ACCESS_VALUES })
  @IsOptional()
  @IsIn(ACCESS_VALUES)
  access?: PortalAccess;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}

@swagger.ApiTags('professor-portal-backoffice')
@Controller('backoffice/professor-portal')
@Roles({ roles: ['ADMIN'] })
@ApiBearerAuth('Authorization')
export class ProfessorPortalController {
  constructor(private readonly service: ProfessorPortalService) {}

  @Get('summary')
  @swagger.ApiOperation({ summary: 'Teacher portal accounts and bookings, in figures' })
  async summary(@Res() res: Response) {
    try {
      const data = await this.service.summary();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('accounts/:id')
  @swagger.ApiOperation({ summary: "One teacher's portal account and bookings" })
  async account(@Param('id', new ParseUUIDPipe()) id: string, @Res() res: Response) {
    try {
      const data = await this.service.account(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('accounts')
  @swagger.ApiOperation({ summary: 'Teachers with their portal account status' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  async accounts(
    @Res() res: Response,
    @Query() query: FetchPortalAccountsDto,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 }) pagination: PaginationData,
  ) {
    try {
      const data = await this.service.accounts(pagination, query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
