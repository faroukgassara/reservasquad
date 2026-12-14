import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as swagger from '@nestjs/swagger';
import { Response } from 'express';
import { Roles } from 'src/common/decorator/roles.decorator';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { assertValidImageFile, validateImgOnly } from 'src/common/validators/file.validator';
import { validateBody } from 'src/component/pos/pos.utils';
import { BlockStoryAuthorDto, ListStoriesDto, PostCentreStoryDto, StorySettingsDto } from 'src/dto/story/story.dto';
import { IRequest } from 'src/interface/request/request.interface';
import { StoryAdminService } from './story-admin.service';
import { sendStoryPhoto } from './story-photo.response';

@swagger.ApiTags('stories-admin')
@Controller('backoffice/espace/stories')
@Roles({ roles: ['ADMIN'] })
@swagger.ApiBearerAuth('Authorization')
export class StoryAdminController {
  constructor(private readonly stories: StoryAdminService) {}

  @Get()
  async list(@Res() res: Response, @Query() query: ListStoriesDto) {
    const dto = await validateBody(ListStoriesDto, query, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.list({ show: dto.show ?? 'live', page: dto.page ?? 1, perPage: dto.perPage ?? 12 }));
  }

  @Get('summary')
  summary(@Res() res: Response) {
    return this.answer(res, () => this.stories.summary());
  }

  @Post()
  @swagger.ApiOperation({ summary: 'Post as Biblio Squad' })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async post(@Req() req: IRequest, @Res() res: Response, @UploadedFile() file: Express.Multer.File, @Body() body: PostCentreStoryDto) {
    const dto = await validateBody(PostCentreStoryDto, body ?? {}, res);
    if (!dto) return undefined;
    return this.answer(res, () => {
      assertValidImageFile(file);
      return this.stories.post(req.user.id, file.buffer, dto);
    });
  }

  @Patch('settings')
  async settings(@Req() req: IRequest, @Res() res: Response, @Body() body: StorySettingsDto) {
    const dto = await validateBody(StorySettingsDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.updateSettings(dto, req.user.id));
  }

  @Patch('authors/:clientId')
  @swagger.ApiOperation({ summary: 'Stop a student from posting, or let them post again' })
  async block(@Req() req: IRequest, @Res() res: Response, @Param('clientId', ParseUUIDPipe) clientId: string, @Body() body: BlockStoryAuthorDto) {
    const dto = await validateBody(BlockStoryAuthorDto, body, res);
    if (!dto) return undefined;
    return this.answer(res, () => this.stories.setBlocked(clientId, dto.blocked, req.user.id));
  }

  @Get(':id/photo')
  photo(@Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return sendStoryPhoto(res, () => this.stories.photo(id));
  }

  @Post(':id/remove')
  remove(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.remove(id, req.user.id));
  }

  @Post(':id/restore')
  restore(@Req() req: IRequest, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    return this.answer(res, () => this.stories.restore(id, req.user.id));
  }

  private async answer(res: Response, run: () => Promise<unknown>) {
    try {
      const data = (await run()) ?? null;
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}
