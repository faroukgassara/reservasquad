import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { assertValidImageFile, validateImgOnly } from 'src/common/validators/file.validator';
import { Response } from 'express';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as swagger from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreditService } from './credit.service';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import {
  ApiPaginationQuery,
  PaginationQuery,
} from 'src/common/decorator/pagination-query.decorator';
import {
  ApiSortingQuery,
  SortingQuery,
} from 'src/common/decorator/sorting-query.decorator';
import {
  ApiSearchQuery,
  SearchQuery,
} from 'src/common/decorator/search-query.decorator';
import { PaginationData, SortingDecoratorOptions } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { IRequest } from 'src/interface/request/request.interface';
import {
  CreateCreditClientDto,
  SetClientPasswordDto,
  UpdateCreditClientDto,
} from 'src/dto/credit/creditClient.dto';
import { CreateCreditDto, CreateCreditPaymentDto } from 'src/dto/credit/credit.dto';
import { ESort } from 'src/enum/sort.enum';

const CLIENT_SORTING_OPTIONS: SortingDecoratorOptions = {
  allowedFields: ['createdAt', 'updatedAt', 'firstName', 'lastName'],
  defaultSort: 'firstName',
  defaultOrder: ESort.asc,
};

// The live list can also be ordered by what each client still owes (computed, not a column).
const CLIENT_LIST_SORTING_OPTIONS: SortingDecoratorOptions = {
  ...CLIENT_SORTING_OPTIONS,
  allowedFields: [...CLIENT_SORTING_OPTIONS.allowedFields, 'remaining'],
};

// The student account's email can differ from the one on the client's card.
const CLIENT_SEARCH = {
  fields: ['firstName', 'lastName', 'phone', 'email', 'cin', 'taxId', 'user.email'],
  byWords: true,
};

@swagger.ApiTags('credit-backoffice')
@Controller('backoffice/credit')
@Roles({ roles: ['ADMIN', 'USER'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.CREATED, description: 'CREATED' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.INTERNAL_SERVER_ERROR, description: 'INTERNAL_SERVER_ERROR' },
)
export class CreditBackofficeController {
  constructor(
    private readonly creditService: CreditService,
    private readonly fileUploadService: FileUploadService,
  ) {}

  private async validateDto<T extends object>(
    cls: new () => T,
    body: object,
    res: Response,
  ): Promise<T | null> {
    const dto = plainToInstance(cls, body);
    const errors = await validate(dto as object);
    if (errors.length > 0) {
      res.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Validation failed',
        errors: errors.map((err) => ({
          field: err.property,
          errors: Object.values(err.constraints || {}),
        })),
      });
      return null;
    }
    return dto;
  }

  @Get('summary')
  @swagger.ApiOperation({ summary: 'Global credit totals' })
  async summary(@Res() res: Response) {
    try {
      const data = await this.creditService.getSummary();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('clients/list')
  @swagger.ApiOperation({ summary: 'List credit clients with their balance' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  @ApiSortingQuery(CLIENT_LIST_SORTING_OPTIONS)
  @ApiSearchQuery(CLIENT_SEARCH)
  async listClients(
    @Res() res: Response,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
    pagination: PaginationData,
    @SortingQuery(CLIENT_LIST_SORTING_OPTIONS) orderBy: Record<string, unknown>[],
    @SearchQuery(CLIENT_SEARCH) search: object,
    @Query('filter') filter?: string,
  ) {
    try {
      const data = await this.creditService.listClients(
        pagination,
        orderBy,
        search as never,
        filter,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('clients')
  @swagger.ApiOperation({ summary: 'Create a credit client' })
  async createClient(
    @Res() res: Response,
    @Req() req: IRequest,
    @Body() body: CreateCreditClientDto,
  ) {
    try {
      const dto = await this.validateDto(CreateCreditClientDto, body, res);
      if (!dto) return;
      const data = await this.creditService.createClient(dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('clients/deleted')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'List soft-deleted credit clients' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  @ApiSortingQuery(CLIENT_SORTING_OPTIONS)
  @ApiSearchQuery(CLIENT_SEARCH)
  async listDeletedClients(
    @Res() res: Response,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
    pagination: PaginationData,
    @SortingQuery(CLIENT_SORTING_OPTIONS) orderBy: Record<string, unknown>[],
    @SearchQuery(CLIENT_SEARCH) search: object,
  ) {
    try {
      const data = await this.creditService.listDeletedClients(
        pagination,
        orderBy,
        search as never,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('clients/:id')
  @swagger.ApiOperation({ summary: 'Credit client detail with credits and payments' })
  async getClient(@Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.creditService.getClientDetail(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('clients/:id/espace-qr')
  @swagger.ApiOperation({
    summary: 'Espace invite QR for an existing client (complete profile / sign in)',
  })
  async getEspaceQr(@Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.creditService.getEspaceInviteQr(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('clients/:id/photo')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: "Replace the profile photo of a client's student account" })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async setClientPhoto(
    @Req() req: IRequest,
    @Res() res: Response,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    try {
      assertValidImageFile(file);
      const data = await this.creditService.setClientPhoto(
        id,
        () => this.fileUploadService.upload('student-avatars', file),
        req.user?.id,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('clients/:id/password')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({
    summary: 'Set the student-space password of a client (creates the account if the client has none)',
  })
  @swagger.ApiBody({ type: SetClientPasswordDto })
  async setClientPassword(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: SetClientPasswordDto,
  ) {
    try {
      const dto = await this.validateDto(SetClientPasswordDto, body, res);
      if (!dto) return;
      const data = await this.creditService.setClientPassword(id, dto.password, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('clients/:id/restore')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Restore a soft-deleted credit client' })
  async restoreClient(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.creditService.restoreClient(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('clients/:id/hard')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Permanently delete a soft-deleted credit client' })
  async hardDeleteClient(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.creditService.hardDeleteClient(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('clients/:id')
  @swagger.ApiOperation({ summary: 'Update a credit client' })
  async updateClient(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: UpdateCreditClientDto,
  ) {
    try {
      const dto = await this.validateDto(UpdateCreditClientDto, body, res);
      if (!dto) return;
      const data = await this.creditService.updateClient(id, dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('clients/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a credit client' })
  async deleteClient(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.creditService.deleteClient(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('credits')
  @swagger.ApiOperation({ summary: 'Add a credit to a client' })
  async createCredit(
    @Res() res: Response,
    @Req() req: IRequest,
    @Body() body: CreateCreditDto,
  ) {
    try {
      const dto = await this.validateDto(CreateCreditDto, body, res);
      if (!dto) return;
      const data = await this.creditService.createCredit(dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('credits/:id/payments')
  @swagger.ApiOperation({ summary: 'Record a payment on a credit' })
  async addPayment(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: CreateCreditPaymentDto,
  ) {
    try {
      const dto = await this.validateDto(CreateCreditPaymentDto, body, res);
      if (!dto) return;
      const data = await this.creditService.addPayment(id, dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('credits/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a credit' })
  async deleteCredit(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.creditService.deleteCredit(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('payments/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a payment' })
  async deletePayment(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.creditService.deletePayment(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
